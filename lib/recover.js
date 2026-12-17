/**
 * Recover usage for sessions the corpus no longer has.
 *
 * The host keeps one projection-cache file per session under
 * `storages/session_projcache/sessions/`, written while the session is in use
 * and left behind when the session is archived or deleted. Those files still
 * carry the `usageQuotaByModel` cell, so a session that disappeared before the
 * live capture ever saw it can still be folded into the archive — this is what
 * makes the very first run (and any later gap) show the sessions that predate
 * the plugin or died between two plugin loads.
 *
 * A sweep keeps a watermark (`usage-quota-recovered.json`, `name → mtime+size`)
 * so a steady state costs one `stat` per cache file and no reads at all; only a
 * new or changed file is parsed. The watermark is a cache: deleting it only
 * costs one full sweep.
 *
 * The reader is deliberately tolerant: a missing directory, a foreign version,
 * a truncated file or a cell of another shape is skipped, never fatal.
 *
 * @module dsh-usage-quota/recover
 */

import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isExcludedRow } from './exclude.js';
import { projectionCacheDirectory, recoveryWatermarkFile, storageDirectory } from './paths.js';
import { PROJECTION_KEY } from './shared.js';
import { sessionRowOf } from './row.js';

/** Ceiling on one cache file; a projection cell that large is not ours. */
const MAX_FILE_BYTES = 32 * 1024 * 1024;

/** Files read in parallel. */
const CONCURRENCY = 4;

/** Watermark format version. */
const WATERMARK_VERSION = 1;

/**
 * Read one cache file and turn its usage cell into a session row.
 * @param directory - cache directory.
 * @param name - file name.
 * @returns the row, or `null` when the file holds nothing usable.
 */
async function readCachedRow(directory, name) {
	const path = join(directory, name);
	try {
		const parsed = JSON.parse(await readFile(path, 'utf8'));
		const record = parsed?.record;
		const cell = record?.rows?.[PROJECTION_KEY];
		if (cell === null || typeof cell !== 'object') return null;
		// A fork's state written by the old stateVersion 2 folded the inherited
		// prefix into its totals. The current projection (stateVersion 3) records
		// the cut and skips it; never import the older double-counted value.
		const inherited = typeof record?.identity?.inheritedEventCount === 'number'
			? record.identity.inheritedEventCount
			: 0;
		if (inherited > 0 && cell.ver !== 3) return null;
		const view = cell.val;
		if (view === null || typeof view !== 'object') return null;
		const id = name.slice(0, -'.json'.length);
		return sessionRowOf(id, view, null, null, false);
	} catch {
		return null;
	}
}

/**
 * Build the recovery sweep for one plugin apply.
 * @param ctx - plugin context, for logging only.
 * @param archive - the archive store.
 * @returns `{ sweep }`, where `sweep` resolves to the number of records written.
 */
export function createRecovery(ctx, archive) {
	/** `file name → { mtimeMs, size }` of the files already folded in. */
	let watermark = null;
	/** One sweep at a time; the interval must not stack up on a slow disk. */
	let running = null;

	/** @returns the cached watermark, loading it on first use. */
	async function readWatermark() {
		if (watermark !== null) return watermark;
		watermark = {};
		try {
			const parsed = JSON.parse(await readFile(recoveryWatermarkFile(), 'utf8'));
			if (parsed !== null && typeof parsed === 'object' && parsed.version === WATERMARK_VERSION
				&& parsed.files !== null && typeof parsed.files === 'object') {
				for (const [name, entry] of Object.entries(parsed.files)) {
					if (entry === null || typeof entry !== 'object') continue;
					if (typeof entry.mtimeMs !== 'number' || typeof entry.size !== 'number') continue;
					watermark[name] = { mtimeMs: entry.mtimeMs, size: entry.size };
				}
			}
		} catch {
			// A missing or unreadable watermark only means one full sweep.
		}
		return watermark;
	}

	/**
	 * Persist the watermark with a temp-file rename.
	 * @returns whether the file was written.
	 */
	async function writeWatermark() {
		if (watermark === null) return false;
		try {
			await mkdir(storageDirectory(), { recursive: true });
			const temporary = `${recoveryWatermarkFile()}.${process.pid}.tmp`;
			await writeFile(temporary, `${JSON.stringify({ version: WATERMARK_VERSION, files: watermark })}\n`, 'utf8');
			await rename(temporary, recoveryWatermarkFile());
			return true;
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: writing the recovery watermark failed (${error instanceof Error ? error.message : String(error)})`);
			return false;
		}
	}

	/**
	 * Fold every session the projection cache still remembers into the archive.
	 * @param options - `{ full }` to ignore the watermark (first run after an
	 * upgrade, or a manual rescan).
	 * @returns the number of records written.
	 */
	async function sweep(options) {
		if (running !== null) return running;
		running = (async () => {
			const directory = projectionCacheDirectory();
			let names;
			try {
				names = (await readdir(directory)).filter(name => name.endsWith('.json'));
			} catch (error) {
				if (error?.code !== 'ENOENT') {
					ctx.logger?.warn?.(`usage-quota: reading the projection cache failed (${error instanceof Error ? error.message : String(error)})`);
				}
				return 0;
			}
			const marks = await readWatermark();
			const full = options?.full === true;
			const seen = new Set();
			let cursor = 0;
			let written = 0;
			let changed = false;
			/**
			 * One worker: claims files until the list is drained.
			 * @returns a promise resolving when the queue is empty.
			 */
			const worker = async () => {
				for (;;) {
					const index = cursor;
					cursor += 1;
					if (index >= names.length) return;
					const name = names[index];
					seen.add(name);
					let info;
					try {
						info = await stat(join(directory, name));
					} catch {
						continue;
					}
					if (!Number.isFinite(info.size) || info.size === 0 || info.size > MAX_FILE_BYTES) continue;
					const mark = marks[name];
					if (!full && mark !== undefined && mark.mtimeMs === info.mtimeMs && mark.size === info.size) continue;
					marks[name] = { mtimeMs: info.mtimeMs, size: info.size };
					changed = true;
					const row = await readCachedRow(directory, name);
					if (row === null || row.total === 0 || isExcludedRow(row)) continue;
					if (archive.upsert([row]) === 'changed') written += 1;
				}
			};
			await archive.load();
			await Promise.all(Array.from({ length: Math.min(CONCURRENCY, names.length) }, worker));
			// A cache file that is gone must be read again if it ever comes back.
			for (const name of Object.keys(marks)) {
				if (seen.has(name)) continue;
				delete marks[name];
				changed = true;
			}
			if (written > 0) await archive.flush();
			if (changed) await writeWatermark();
			return written;
		})().finally(() => {
			running = null;
		});
		return running;
	}

	return { sweep };
}

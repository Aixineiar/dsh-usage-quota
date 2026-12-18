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
 * new or changed file is parsed. A file enters the watermark only after its
 * content was either parsed into a valid row or found to be a well-formed
 * foreign/obsolete document. A transient read or parse failure stays out of
 * the watermark so the next sweep retries it, even when its size and mtime do
 * not change. The watermark is a cache: deleting it only costs one full sweep.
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
 * @returns `{ status:'row', row }`, `{ status:'invalid' }` for a well-formed
 * document that deterministically holds nothing for this plugin, or
 * `{ status:'retry' }` when the file could not be read or parsed.
 */
async function readCachedRow(directory, name) {
	const path = join(directory, name);
	let text;
	try {
		text = await readFile(path, 'utf8');
	} catch {
		return { status: 'retry' };
	}
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		// The host may be in the middle of replacing this file; retry next sweep.
		return { status: 'retry' };
	}
	const record = parsed?.record;
	const cell = record?.rows?.[PROJECTION_KEY];
	if (cell === null || typeof cell !== 'object') return { status: 'invalid' };
	// A fork's state written by the older stateVersion 2 folded the inherited
	// prefix into its totals. The current projection (stateVersion 3) records
	// the cut and skips it; never import the older double-counted value.
	const inherited = typeof record?.identity?.inheritedEventCount === 'number'
		? record.identity.inheritedEventCount
		: 0;
	if (inherited > 0 && cell.ver !== 3) return { status: 'invalid' };
	const view = cell.val;
	if (view === null || typeof view !== 'object') return { status: 'invalid' };
	const id = name.slice(0, -'.json'.length);
	const row = sessionRowOf(id, view, null, null, false);
	if (row === null) return { status: 'invalid' };
	return { status: 'row', row };
}

/**
 * Build the recovery sweep for one plugin apply.
 * @param ctx - plugin context, for logging only.
 * @param archive - the archive store.
 * @param options - `{ onSweepComplete }`; the callback receives the number of
 * archive records written when a sweep finishes.
 * @returns `{ sweep, waitForFirstSweep }`.
 */
export function createRecovery(ctx, archive, options = {}) {
	const onSweepComplete = typeof options?.onSweepComplete === 'function' ? options.onSweepComplete : null;
	/** `file name → { mtimeMs, size }` of the files already folded in. */
	let watermark = null;
	/** One sweep at a time; the interval must not stack up on a slow disk. */
	let running = null;
	/** Marks changed since the last successful watermark write. */
	let watermarkDirty = false;
	/** The archive still holds changes from a sweep whose flush failed. */
	let flushPending = false;
	/** Whether a sweep has ever been started, and the first one's completion. */
	let sweepStarted = false;
	let resolveFirstSweep;
	const firstSweep = new Promise((resolve) => {
		resolveFirstSweep = resolve;
	});

	/**
	 * Wait for the first sweep when one has started. A boot sequence starts the
	 * sweep before any route can read, so a first snapshot uses this bounded
	 * wait to include the backfill it needs.
	 * @returns `true` when the first sweep finished, `false` when none started.
	 */
	async function waitForFirstSweep() {
		if (!sweepStarted) return false;
		await firstSweep;
		return true;
	}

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
	 * Retry a failed archive flush and write the watermark only after every
	 * required write succeeded. A failed flush keeps both the in-memory marks
	 * and the archive's pending changes so the next sweep (or boot) retries
	 * instead of recording progress the disk never accepted.
	 * @param flushNeeded - whether this sweep produced or inherited archive writes.
	 * @returns whether the archive is settled.
	 */
	async function settleWrites(flushNeeded) {
		let flushed = true;
		if (flushNeeded) {
			try {
				flushed = await archive.flush();
			} catch (error) {
				ctx.logger?.warn?.(`usage-quota: flushing recovered rows failed (${error instanceof Error ? error.message : String(error)})`);
				flushed = false;
			}
			flushPending = !flushed;
		}
		if (flushed && watermarkDirty && await writeWatermark()) watermarkDirty = false;
		return flushed;
	}

	/**
	 * Fold every session the projection cache still remembers into the archive.
	 * @param options - `{ full }` to ignore the watermark (first run after an
	 * upgrade, or a manual rescan).
	 * @returns the number of records written.
	 */
	async function sweep(options) {
		if (running !== null) return running;
		sweepStarted = true;
		const task = (async () => {
			const directory = projectionCacheDirectory();
			let names;
			try {
				names = (await readdir(directory)).filter(name => name.endsWith('.json'));
			} catch (error) {
				if (error?.code !== 'ENOENT') {
					ctx.logger?.warn?.(`usage-quota: reading the projection cache failed (${error instanceof Error ? error.message : String(error)})`);
				}
				// A readdir failure must not discard a pending retry from an
				// earlier sweep whose archive flush failed.
				await settleWrites(flushPending);
				return 0;
			}
			const marks = await readWatermark();
			const full = options?.full === true;
			const seen = new Set();
			let cursor = 0;
			let written = 0;
			/**
			 * Record that one file's content was classified successfully.
			 * @param name - cache file name.
			 * @param info - its stat result at read time.
			 */
			const remember = (name, info) => {
				const previous = marks[name];
				if (previous !== undefined && previous.mtimeMs === info.mtimeMs && previous.size === info.size) return;
				marks[name] = { mtimeMs: info.mtimeMs, size: info.size };
				watermarkDirty = true;
			};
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
						// A transient stat failure leaves any previous mark alone;
						// an unmarked file will be tried again on the next sweep.
						continue;
					}
					if (!Number.isFinite(info.size) || info.size === 0 || info.size > MAX_FILE_BYTES) continue;
					const mark = marks[name];
					if (!full && mark !== undefined && mark.mtimeMs === info.mtimeMs && mark.size === info.size) continue;
					const outcome = await readCachedRow(directory, name);
					// A read/parse failure is retryable: it never enters the
					// watermark, so an unchanged mtime/size cannot hide it forever.
					if (outcome.status === 'retry') continue;
					remember(name, info);
					if (outcome.status !== 'row') continue;
					const row = outcome.row;
					if (row.total === 0 || isExcludedRow(row)) continue;
					if (archive.upsert([row]) === 'changed') written += 1;
				}
			};
			try {
				await archive.load();
			} catch (error) {
				ctx.logger?.warn?.(`usage-quota: recovery skipped because the archive is unreadable (${error instanceof Error ? error.message : String(error)})`);
				return 0;
			}
			await Promise.all(Array.from({ length: Math.min(CONCURRENCY, names.length) }, worker));
			// A cache file that is gone must be read again if it ever comes back.
			for (const name of Object.keys(marks)) {
				if (seen.has(name)) continue;
				delete marks[name];
				watermarkDirty = true;
			}
			await settleWrites(written > 0 || flushPending);
			return written;
		})();
		/** @type {number} */
		let written = 0;
		running = task
			.then((count) => {
				written = count;
				return count;
			})
			.finally(() => {
				running = null;
				if (onSweepComplete !== null) {
					try {
						onSweepComplete(written);
					} catch (error) {
						ctx.logger?.warn?.(`usage-quota: recovery completion callback failed (${error instanceof Error ? error.message : String(error)})`);
					}
				}
				resolveFirstSweep(true);
			});
		return running;
	}

	return { sweep, waitForFirstSweep };
}

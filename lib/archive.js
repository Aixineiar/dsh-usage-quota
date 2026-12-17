/**
 * Durable per-session usage archive.
 *
 * The corpus is the live session log: archive or delete a session and it drops
 * out of `listSessions()`, which used to mean its tokens disappeared from the
 * page. This store keeps one aggregate record per session the plugin has ever
 * seen, so the numbers outlive the log entry. Every snapshot folds the live
 * corpus into the store, and a snapshot asked for `archived` folds the retired
 * records back into the result.
 *
 * Storage is an append-only log (`usage-quota-archive.jsonl`): one JSON object
 * per line, records rewritten in place by appending the newer version, and a
 * tombstone line (`{ id, removed: true }`) for a record that must go away.
 * Appending costs one line per changed session instead of "read the whole file,
 * parse it, serialize everything, write it back", which is what the previous
 * single-document format did on every flush. The log is compacted — rewritten
 * atomically from memory — once the appended lines reach half the record count,
 * so the file cannot grow without bound.
 *
 * A crash can leave a truncated last line; `load()` skips unparsable lines and
 * repairs the trailing newline before the next append, so one torn write can
 * never merge two records into one broken line.
 *
 * A file written by the single-document format is imported once and renamed to
 * `usage-quota-archive.json.migrated`.
 *
 * @module dsh-usage-quota/archive
 */

import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { isExcludedRow } from './exclude.js';
import { archiveFile, legacyArchiveFile, storageDirectory } from './paths.js';

/** Record version; a line of another version is ignored rather than guessed at. */
const VERSION = 1;

/** Retired sessions kept; the oldest by `updatedAt` are dropped beyond this. */
const MAX_SESSIONS = 4000;

/** Day buckets kept per model — the same horizon the client charts. */
const DAYS_KEPT = 371;

/** Lines the log may carry before a compaction rewrites it. */
const COMPACT_MIN_LINES = 128;

/** @param value - candidate count. @returns a non-negative integer. */
function int(value) {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Copy a day map, keeping only the newest `DAYS_KEPT` positive buckets.
 * @param days - `{ 'YYYY-MM-DD': tokens }`.
 * @returns a compact copy.
 */
function copyDays(days) {
	const source = days !== null && typeof days === 'object' ? days : {};
	const keys = Object.keys(source).filter(day => typeof day === 'string' && day.length >= 10).sort();
	const result = {};
	for (const day of keys.slice(-DAYS_KEPT)) {
		const tokens = int(source[day]);
		if (tokens > 0) result[day] = tokens;
	}
	return result;
}

/**
 * Copy an hour-band map, keeping only well-formed weekday-hour slots.
 * @param bands - `{ slot: [uncachedInput, output, cacheRead, cacheWrite] }`.
 * @returns a compact copy.
 */
function copyBands(bands) {
	const source = bands !== null && typeof bands === 'object' ? bands : {};
	const result = {};
	for (const [slot, value] of Object.entries(source)) {
		const index = Number(slot);
		if (!Number.isInteger(index) || index < 0 || index > 167) continue;
		if (!Array.isArray(value) || value.length !== 4) continue;
		const buckets = value.map(int);
		if (buckets[0] + buckets[1] + buckets[2] + buckets[3] === 0) continue;
		result[String(index)] = buckets;
	}
	return result;
}

/**
 * Copy one session model entry.
 * @param model - live projection model entry.
 * @returns the stored shape.
 */
function copyModel(model) {
	const source = model !== null && typeof model === 'object' ? model : {};
	const uncachedInput = int(source.uncachedInput);
	const output = int(source.output);
	const cacheRead = int(source.cacheRead);
	const cacheWrite = int(source.cacheWrite);
	return {
		key: typeof source.key === 'string' ? source.key : '',
		provider: typeof source.provider === 'string' ? source.provider : '',
		model: typeof source.model === 'string' ? source.model : '',
		uncachedInput,
		output,
		cacheRead,
		cacheWrite,
		total: int(source.total) || uncachedInput + output + cacheRead + cacheWrite,
		requests: int(source.requests),
		days: copyDays(source.days),
		bands: copyBands(source.bands),
	};
}

/**
 * Copy one session row into the stored shape.
 * @param session - live session row from the snapshot.
 * @returns the stored record.
 */
function copySession(session) {
	const source = session !== null && typeof session === 'object' ? session : {};
	const models = Array.isArray(source.models) ? source.models.map(copyModel).filter(model => model.key !== '') : [];
	const days = Array.isArray(source.days)
		? source.days
			.map(entry => ({
				day: typeof entry?.day === 'string' ? entry.day : '',
				total: int(entry?.total),
			}))
			.filter(entry => entry.day.length >= 10 && entry.total > 0)
		: [];
	return {
		id: typeof source.sessionId === 'string' ? source.sessionId : '',
		title: typeof source.title === 'string' && source.title !== '' ? source.title : null,
		cwd: typeof source.cwd === 'string' ? source.cwd : null,
		createdAt: int(source.createdAt),
		updatedAt: int(source.updatedAt),
		origin: source.origin === 'subagent' ? 'subagent' : source.origin === 'side' ? 'side' : null,
		parentSessionId: typeof source.parentSessionId === 'string' ? source.parentSessionId : null,
		total: int(source.total),
		requests: int(source.requests),
		models,
		days,
		savedAt: Date.now(),
	};
}

/**
 * Are two stored records the same measurement? `savedAt` is deliberately
 * ignored: rewriting the file for a clock tick would write on every snapshot.
 * @param left - stored record.
 * @param right - stored record.
 * @returns whether nothing observable changed.
 */
function sameRecord(left, right) {
	if (left.total !== right.total || left.requests !== right.requests) return false;
	if (left.updatedAt !== right.updatedAt || left.title !== right.title) return false;
	if (left.models.length !== right.models.length) return false;
	return left.models.every((model, index) => {
		const other = right.models[index];
		return other.key === model.key && other.total === model.total && other.requests === model.requests;
	});
}

/**
 * Parse one log line into a stored record, or a tombstone.
 * @param line - one line of the log.
 * @returns `{ record }`, `{ removed: id, tombstone }`, or `null` when the line is unusable.
 */
function parseLine(line) {
	let parsed;
	try {
		parsed = JSON.parse(line);
	} catch {
		return null;
	}
	if (parsed === null || typeof parsed !== 'object') return null;
	const id = typeof parsed.id === 'string' ? parsed.id : '';
	if (id === '') return null;
	if (parsed.removed === true) return { removed: id, tombstone: true };
	const record = copySession({ ...parsed, sessionId: id });
	if (record.total === 0) return { removed: id, tombstone: false };
	// A record kept before the exclusion rule existed is dropped on read, so the
	// log heals itself instead of needing a migration.
	if (isExcludedRow(record)) return { removed: id, tombstone: false };
	return { record };
}

/**
 * Archive store bound to one plugin apply.
 * @param ctx - plugin context, for logging only.
 * @returns `{ load, upsert, flush, records }`.
 */
export function createArchiveStore(ctx) {
	const path = archiveFile();
	/** `id → record`, or `null` until the log has been read. */
	let doc = null;
	/** One in-flight load, shared by every caller. */
	let loading = null;
	/** Records whose newest value is not in the log yet. */
	const pendingIds = new Set();
	/** Ids that must disappear from the log. */
	const removedIds = new Set();
	/** Lines appended since the last compaction. */
	let appended = 0;
	/** A compaction the next flush must perform (the log carries stale entries). */
	let compactWanted = false;
	/** Serializes flushes. */
	let flushing = null;

	/** @returns the log lines for every pending change. */
	function pendingLines() {
		const lines = [];
		for (const id of removedIds) lines.push(JSON.stringify({ id, removed: true }));
		for (const id of pendingIds) {
			const record = doc.sessions[id];
			if (record !== undefined) lines.push(JSON.stringify(record));
		}
		return lines;
	}

	/**
	 * Rewrite the whole log from memory: compaction, and the crash-safe path.
	 * @returns whether the rewrite succeeded.
	 */
	async function rewrite() {
		const lines = Object.values(doc.sessions).map(record => JSON.stringify(record));
		const temporary = `${path}.${process.pid}.tmp`;
		const handle = await open(temporary, 'w');
		try {
			await handle.writeFile(lines.length === 0 ? '' : `${lines.join('\n')}\n`, 'utf8');
			await handle.sync();
		} finally {
			await handle.close();
		}
		await rename(temporary, path);
		appended = lines.length;
		return true;
	}

	/**
	 * Import the single-document file this bundle wrote before the log format.
	 * @returns the imported records, or `null` when there is nothing to import.
	 */
	async function importLegacy() {
		let text;
		try {
			text = await readFile(legacyArchiveFile(), 'utf8');
		} catch {
			return null;
		}
		let parsed;
		try {
			parsed = JSON.parse(text);
		} catch {
			return null;
		}
		const sessions = parsed?.sessions !== null && typeof parsed?.sessions === 'object' ? parsed.sessions : {};
		const records = {};
		for (const [id, value] of Object.entries(sessions)) {
			const outcome = parseLine(JSON.stringify({ ...value, id }));
			if (outcome !== null && outcome.record !== undefined) records[outcome.record.id] = outcome.record;
		}
		try {
			await rename(legacyArchiveFile(), `${legacyArchiveFile()}.migrated`);
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: could not retire the legacy archive (${error instanceof Error ? error.message : String(error)})`);
		}
		return records;
	}

	/**
	 * Read the log into memory, repairing a torn tail first.
	 * @returns the records.
	 */
	async function readLog() {
		const records = {};
		let text = null;
		try {
			text = await readFile(path, 'utf8');
		} catch (error) {
			if (error?.code !== 'ENOENT') {
				ctx.logger?.warn?.(`usage-quota: reading the session archive failed (${error instanceof Error ? error.message : String(error)})`);
			}
		}
		if (text !== null) {
			let damaged = 0;
			let filtered = 0;
			for (const line of text.split('\n')) {
				if (line.trim() === '') continue;
				const outcome = parseLine(line);
				if (outcome === null) {
					damaged += 1;
					continue;
				}
				if (outcome.removed !== undefined) {
					delete records[outcome.removed];
					removedIds.delete(outcome.removed);
					if (outcome.tombstone !== true) filtered += 1;
					continue;
				}
				const previous = records[outcome.record.id];
				if (previous !== undefined && previous.updatedAt > outcome.record.updatedAt) continue;
				records[outcome.record.id] = outcome.record;
				removedIds.delete(outcome.record.id);
			}
			if (damaged > 0) ctx.logger?.warn?.(`usage-quota: skipped ${damaged} damaged line(s) in the session archive`);
			// A line the log should no longer carry (damaged, or a record that is now
			// excluded) is what the next rewrite drops.
			if (damaged > 0 || filtered > 0) compactWanted = true;
			if (text !== '' && !text.endsWith('\n')) {
				// A torn last line would otherwise be joined by the next append.
				try {
					await writeFile(path, '\n', { flag: 'a' });
				} catch {
					// An unwritable log is reported by the next flush.
				}
			}
			appended = Object.keys(records).length;
		}
		if (Object.keys(records).length === 0) {
			const imported = await importLegacy();
			if (imported !== null) {
				for (const [id, record] of Object.entries(imported)) records[id] = record;
				for (const id of Object.keys(records)) pendingIds.add(id);
			}
		}
		return records;
	}

	/**
	 * Read the archive once; later calls reuse the parsed document.
	 * @returns the records, keyed by session id.
	 */
	async function load() {
		if (doc !== null) return doc;
		if (loading !== null) return loading;
		loading = (async () => {
			const records = await readLog();
			doc = { version: VERSION, sessions: records };
			loading = null;
			prune();
			if (pendingIds.size > 0 || removedIds.size > 0 || compactWanted) void flush();
			return doc;
		})().catch((error) => {
			loading = null;
			ctx.logger?.warn?.(`usage-quota: opening the session archive failed (${error instanceof Error ? error.message : String(error)})`);
			doc = doc ?? { version: VERSION, sessions: {} };
			return doc;
		});
		return loading;
	}

	/**
	 * Fold the live sessions into the store.
	 * @param sessions - live session rows.
	 * @returns `'changed'`, `'unchanged'`, or `'not-ready'` before the log has
	 * been read — in which case the caller should retry after `load()`.
	 */
	function upsert(sessions) {
		if (doc === null) return 'not-ready';
		let changed = false;
		for (const session of Array.isArray(sessions) ? sessions : []) {
			const next = copySession(session);
			if (next.id === '') continue;
			if (isExcludedRow(next)) {
				// A session captured before its title arrived turns out to be a side
				// chat: forget the record instead of keeping an untitled copy of it.
				if (doc.sessions[next.id] !== undefined) {
					delete doc.sessions[next.id];
					pendingIds.delete(next.id);
					removedIds.add(next.id);
					changed = true;
				}
				continue;
			}
			if (next.total === 0) continue;
			const previous = doc.sessions[next.id];
			if (previous !== undefined) {
				if (sameRecord(previous, next)) continue;
				// A projection-cache read can be older than the live capture; never let
				// it walk a record backwards.
				if (next.updatedAt <= previous.updatedAt && next.total < previous.total) continue;
			}
			doc.sessions[next.id] = next;
			pendingIds.add(next.id);
			changed = true;
		}
		return changed ? 'changed' : 'unchanged';
	}

	/**
	 * Keep the store bounded: the newest `MAX_SESSIONS` records win.
	 * @returns whether anything was dropped.
	 */
	function prune() {
		if (doc === null) return false;
		const ids = Object.keys(doc.sessions);
		if (ids.length <= MAX_SESSIONS) return false;
		const ordered = ids
			.map(id => doc.sessions[id])
			.sort((left, right) => right.updatedAt - left.updatedAt);
		const kept = {};
		for (const record of ordered.slice(0, MAX_SESSIONS)) kept[record.id] = record;
		for (const id of ids) if (kept[id] === undefined) removedIds.add(id);
		doc.sessions = kept;
		return true;
	}

	/**
	 * Append every pending change, compacting when the log has grown enough.
	 * Concurrent calls share one write.
	 * @returns whether the log was written.
	 */
	async function flush() {
		if (flushing !== null) {
			await flushing;
			if (pendingIds.size === 0 && removedIds.size === 0 && !compactWanted) return false;
		}
		flushing = (async () => {
			if (doc === null) return false;
			if (pendingIds.size === 0 && removedIds.size === 0 && !compactWanted) return false;
			// Bound the store before deciding what to write, so a pruned record
			// never comes back through a line that is still pending.
			prune();
			const lines = pendingLines();
			const compact = compactWanted;
			pendingIds.clear();
			removedIds.clear();
			compactWanted = false;
			const limit = Math.max(COMPACT_MIN_LINES, Math.ceil(Object.keys(doc.sessions).length * 0.5));
			try {
				await mkdir(storageDirectory(), { recursive: true });
				if (compact || appended + lines.length > limit) {
					await rewrite();
					return true;
				}
				if (lines.length === 0) return false;
				const handle = await open(path, 'a');
				try {
					await handle.writeFile(`${lines.join('\n')}\n`, 'utf8');
					await handle.sync();
				} finally {
					await handle.close();
				}
				appended += lines.length;
				return true;
			} catch (error) {
				// Put the changes back: the next flush must not lose them.
				for (const line of lines) {
					const outcome = parseLine(line);
					if (outcome === null) continue;
					if (outcome.removed !== undefined) removedIds.add(outcome.removed);
					else pendingIds.add(outcome.record.id);
				}
				compactWanted = compactWanted || compact;
				ctx.logger?.warn?.(`usage-quota: writing the session archive failed (${error instanceof Error ? error.message : String(error)})`);
				return false;
			}
		})();
		try {
			return await flushing;
		} finally {
			flushing = null;
		}
	}

	/** @returns the stored records, keyed by session id. */
	function records() {
		return doc === null ? {} : doc.sessions;
	}

	return { load, upsert, flush, records };
}

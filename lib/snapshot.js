/**
 * Corpus-wide token aggregation for the usage page.
 *
 * The page needs every live session, not one: this module reads the logical
 * session corpus through `sessionQuery`, takes each session's
 * `usageQuotaByModel` projection, and folds the results into one snapshot.
 *
 * Costs are held down on purpose:
 *   - each session is read with a KEY-RESTRICTED projection read
 *     (`inspectSession` + `sessionProjections.snapshot(session, [key])`, so the
 *     host folds one client unit per session instead of every registered one),
 *   - observations are cached per session: a committed event invalidates only
 *     the affected session, so a rebuild re-observes only changed, new or
 *     previously failed sessions,
 *   - a committed event raises a dirty flag and the next read rebuilds once
 *     the shortest rebuild interval has passed, instead of rebuilding on every
 *     event,
 *   - every observation and the build as a whole carry a deadline, and the
 *     returned snapshot owns its arrays and aggregates, so one stalled read
 *     can neither hold a response open forever nor mutate a returned value
 *     after the guard has fired.
 *
 * @module dsh-usage-quota/snapshot
 */

import { createArchiveStore } from './archive.js';
import { isExcludedRow } from './exclude.js';
import { dayOf, hostTimeZone, shiftDay } from './schedule.js';
import { HISTORY_DAYS, PROJECTION_KEY } from './shared.js';
import { copyBands, copyModelDays, sessionRowOf } from './row.js';

/** Reuse window for one built snapshot. */
const MEMO_TTL_MS = 12_000;

/** Shortest gap between two rebuilds caused by committed events. */
const MIN_REBUILD_MS = 2_000;

/** Wall-clock budget for one build; the result is marked partial when exceeded. */
const BUILD_BUDGET_MS = 8_000;

/** Extra time the whole-build guard allows the workers before it stops waiting. */
const BUILD_GUARD_MS = 1_500;

/** Deadline for one session observation. */
const OBSERVATION_TIMEOUT_MS = 4_000;

/** Sessions observed in parallel. */
const CONCURRENCY = 4;

/** Bounded wait for the initial projection-cache backfill in the first build. */
const RECOVERY_WAIT_MS = 2_000;

/** Ceiling on total `(session × model)` hour-band entries carried to the client. */
const MAX_BAND_ENTRIES = 20_000;

/** The one projection unit this module reads. */
const REQUESTED_KEYS = Object.freeze([PROJECTION_KEY]);

/** @param value - candidate timeout. @param fallback - production default. @returns a positive finite number. */
function positiveNumber(value, fallback) {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

/** @param value - candidate timeout. @param fallback - production default. @returns a finite number at least zero. */
function nonNegativeNumber(value, fallback) {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * Oldest day key carried in per-model day maps and archive records. The chart
 * window is applied by the client at render time and never trims this history.
 * @param now - epoch milliseconds.
 * @returns a `YYYY-MM-DD` key in the host's own day.
 */
function historyFloor(now) {
	return shiftDay(dayOf(now), -(HISTORY_DAYS - 1));
}

/**
 * The host's day basis, published so the browser can name the same day the
 * host bucketed history into.
 * @param now - epoch milliseconds.
 * @returns `{ name, offsetMinutes }`.
 */
function timezoneOf(now) {
	return {
		name: hostTimeZone(),
		offsetMinutes: -new Date(now).getTimezoneOffset(),
	};
}

/**
 * Dispose one observation lease however it exposes disposal.
 *
 * The host returns a plain `{ dispose }` lease today; `Symbol.dispose` is kept
 * because a future revision may hand out an `AsyncDisposable` instead.
 * @param observation - lease returned by `observeSession`.
 */
function release(observation) {
	try {
		if (typeof observation?.dispose === 'function') {
			void observation.dispose();
			return;
		}
		const symbol = typeof Symbol === 'function' ? Symbol.dispose : undefined;
		if (symbol !== undefined && typeof observation?.[symbol] === 'function') observation[symbol]();
	} catch {
		// A lease that refuses disposal leaks only until the process turns over.
	}
}

/**
 * Await one promise with a deadline of its own.
 * @param promise - the work to bound.
 * @param ms - deadline in milliseconds.
 * @returns `{ ok: true, value }`, or `{ ok: false, error }` when the deadline won or the work rejected.
 */
async function withDeadline(promise, ms) {
	let timer;
	try {
		const guard = new Promise((resolve) => {
			timer = setTimeout(() => resolve(Symbol.for('usage-quota.timeout')), ms);
			if (typeof timer.unref === 'function') timer.unref();
		});
		const settled = await Promise.race([promise, guard]);
		if (settled === Symbol.for('usage-quota.timeout')) return { ok: false };
		return { ok: true, value: settled };
	} catch (error) {
		return { ok: false, error };
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

/**
 * Fold one session model entry into the corpus-wide model map.
 * @param map - `key → aggregate`.
 * @param model - one session model entry.
 * @param lastAt - newest observation time known for the model.
 */
function foldModel(map, model, lastAt) {
	const aggregate = map.get(model.key);
	if (aggregate === undefined) {
		map.set(model.key, {
			key: model.key,
			provider: model.provider,
			model: model.model,
			uncachedInput: model.uncachedInput,
			output: model.output,
			cacheRead: model.cacheRead,
			cacheWrite: model.cacheWrite,
			total: model.total,
			requests: model.requests,
			sessions: 1,
			lastAt,
			days: { ...model.days },
		});
		return;
	}
	aggregate.uncachedInput += model.uncachedInput;
	aggregate.output += model.output;
	aggregate.cacheRead += model.cacheRead;
	aggregate.cacheWrite += model.cacheWrite;
	aggregate.total += model.total;
	aggregate.requests += model.requests;
	aggregate.sessions += 1;
	aggregate.lastAt = Math.max(aggregate.lastAt, lastAt);
	for (const [day, tokens] of Object.entries(model.days)) {
		aggregate.days[day] = (aggregate.days[day] ?? 0) + tokens;
	}
}

/**
 * Turn one archive record back into a session row the client already knows how
 * to render, flagged so the page can label it.
 * @param record - stored session record.
 * @param archived - whether the host still holds this session (archived), as
 * opposed to having deleted its log.
 * @param floor - oldest day key kept in model day maps.
 * @returns the session row.
 */
function archivedRow(record, archived, floor) {
	return {
		sessionId: record.id,
		title: record.title,
		cwd: record.cwd,
		createdAt: record.createdAt,
		updatedAt: record.updatedAt,
		origin: record.origin,
		parentSessionId: record.parentSessionId,
		live: false,
		archived: archived === true,
		deleted: archived !== true,
		models: record.models.map(model => ({
			key: model.key,
			provider: model.provider,
			model: model.model,
			uncachedInput: model.uncachedInput,
			output: model.output,
			cacheRead: model.cacheRead,
			cacheWrite: model.cacheWrite,
			total: model.total,
			requests: model.requests,
			days: copyModelDays(model.days, floor),
			bands: copyBands(model.bands),
		})),
		total: record.total,
		requests: record.requests,
		bandsOmitted: false,
	};
}

/**
 * Build the usage snapshot source.
 * @param ctx - plugin context; `sessionQuery` and `sessionProjections` are used
 * when present.
 * @param sharedArchive - the plugin's one archive store, so the live capture and
 * this reader write the same file; a private store is made when omitted.
 * @param options - testable timing and coordination overrides:
 * `{ memoTtlMs, minRebuildMs, buildBudgetMs, buildGuardMs, observationTimeoutMs,
 * concurrency, recoveryWaitMs, waitForRecovery }`. Production defaults are used
 * for every omitted value.
 * @returns `{ read, markDirty, markArchiveDirty }`.
 */
export function createSnapshotSource(ctx, sharedArchive, options = {}) {
	const archive = sharedArchive ?? createArchiveStore(ctx);
	const memoTtlMs = positiveNumber(options?.memoTtlMs, MEMO_TTL_MS);
	const minRebuildMs = nonNegativeNumber(options?.minRebuildMs, MIN_REBUILD_MS);
	const buildBudgetMs = positiveNumber(options?.buildBudgetMs, BUILD_BUDGET_MS);
	const buildGuardMs = positiveNumber(options?.buildGuardMs, BUILD_GUARD_MS);
	const observationTimeoutMs = positiveNumber(options?.observationTimeoutMs, OBSERVATION_TIMEOUT_MS);
	const concurrency = Math.max(1, Math.floor(positiveNumber(options?.concurrency, CONCURRENCY)));
	const recoveryWaitMs = nonNegativeNumber(options?.recoveryWaitMs, RECOVERY_WAIT_MS);
	const waitForRecovery = typeof options?.waitForRecovery === 'function' ? options.waitForRecovery : null;
	const memos = new Map();
	const inflight = new Map();
	/** Per-session observation cache: `id → { row, excluded, signature, version }`. */
	const sessionCache = new Map();
	/** `id → liveRevision` at the newest invalidation of that session. */
	const invalidatedAt = new Map();
	/** Sessions observed before this live revision are no longer cacheable. */
	let globalInvalidatedAt = 0;
	/** Bumped by every live event/invalidation. */
	let liveRevision = 0;
	/** Bumped when the archive changes outside a live build (for example a sweep). */
	let archiveRevision = 0;
	/** Whether a committed event or archive change awaits a rebuild. */
	let dirty = false;
	/** When the last build finished, for the shortest-rebuild-interval rule. */
	let lastBuildAt = 0;

	/**
	 * Record that the live corpus changed. With an id, only that session's
	 * observation is invalidated; without one, every cached observation is
	 * discarded. Memoized values stay in place and the next read decides
	 * whether enough time has passed to rebuild.
	 * @param id - changed session id, when known.
	 */
	function markDirty(id) {
		dirty = true;
		liveRevision += 1;
		if (typeof id === 'string' && id !== '') {
			invalidatedAt.set(id, liveRevision);
			return;
		}
		globalInvalidatedAt = liveRevision;
		invalidatedAt.clear();
		sessionCache.clear();
	}

	/**
	 * Record that archived records changed without any live observation
	 * changing (a recovery sweep or another archive-only write). The live
	 * observation cache stays valid; the next archived-view read rebuilds.
	 */
	function markArchiveDirty() {
		archiveRevision += 1;
		dirty = true;
	}

	/**
	 * Ids the host archived: the workspace registry keeps such a session in
	 * place — it only hides it from the sidebar, and the log stays on disk. That
	 * set is what separates 已归档 from 已删除; guessing from our own records
	 * cannot tell them apart.
	 * @returns archived session ids; empty when the registry exposes no getter.
	 */
	function archivedIds() {
		try {
			const raw = ctx.get('workspaceRegistry')?.archivedSessionIds;
			if (Array.isArray(raw)) return new Set(raw.map(id => String(id)));
		} catch {
			// A registry without this getter simply reports an empty archive set.
		}
		return new Set();
	}

	/**
	 * Fields of a corpus record that affect a row besides its projection view.
	 * @param record - corpus record.
	 * @returns a compact signature.
	 */
	function signatureOf(record) {
		const header = record?.header ?? {};
		return [
			record?.live === true ? '1' : '0',
			record?.updatedAt ?? '',
			header.createdAt ?? '',
			header.cwd ?? '',
			header.origin ?? '',
			header.parentSession ?? '',
			header.updatedAt ?? '',
		].join('\u0001');
	}

	/**
	 * Return the cached observation for one session when it is still current.
	 * @param id - session id.
	 * @param signature - current corpus-record signature.
	 * @returns the cache entry, or undefined when it must be observed again.
	 */
	function cachedEntry(id, signature) {
		const entry = sessionCache.get(id);
		if (entry === undefined || entry.signature !== signature) return undefined;
		if (entry.version < globalInvalidatedAt) return undefined;
		const invalidated = invalidatedAt.get(id);
		if (invalidated !== undefined && entry.version < invalidated) return undefined;
		return entry;
	}

	/**
	 * Clone one observed row for use in a single build, applying the history
	 * window. The cache owns its copy and is never mutated by `capBands` or by
	 * returned snapshots.
	 * @param row - cached client-facing row.
	 * @param floor - oldest day key kept in model day maps.
	 * @returns a fresh row.
	 */
	function cloneRow(row, floor) {
		return {
			...row,
			models: row.models.map(model => ({
				...model,
				days: copyModelDays(model.days, floor),
				bands: copyBands(model.bands),
			})),
			bandsOmitted: false,
		};
	}

	/**
	 * Add one observation entry to the running accumulator. A live row is
	 * counted once; an excluded row only travels on so the archive can forget
	 * it; an empty row contributes nothing.
	 * @param result - accumulator.
	 * @param entry - `{ row, excluded }`.
	 * @param floor - oldest day key kept in model day maps.
	 */
	function applyEntry(result, entry, floor) {
		if (entry.row === null) return;
		const row = cloneRow(entry.row, floor);
		if (entry.excluded) {
			// Keep the retired row in the observation so the archive can forget it;
			// a side chat must not survive in the "include deleted" view after its
			// live counterpart has stopped spending.
			result.excluded.push(row);
			return;
		}
		result.sessions.push(row);
		for (const model of row.models) {
			foldModel(result.modelMap, model, row.updatedAt);
			for (const [day, tokens] of Object.entries(model.days)) {
				result.dayMap.set(day, (result.dayMap.get(day) ?? 0) + tokens);
			}
		}
	}

	/**
	 * The unit value out of one projection snapshot.
	 * @param snapshot - a projection snapshot, possibly absent.
	 * @returns the `usageQuotaByModel` value, or `undefined`.
	 */
	function unitOf(snapshot) {
		const value = snapshot?.values?.[PROJECTION_KEY];
		return value === null ? undefined : value;
	}

	/**
	 * Read the one unit from a Session or from its read-only data.
	 *
	 * `getProjections(subject, keys)` is the read face of the running host;
	 * `snapshot(session, keys)` is its deprecated alias there and the only face
	 * on a 0.2 host. Both fold just the selected unit, and both accept either a
	 * Session or the data a lease carries.
	 * @param projections - the `sessionProjections` registry.
	 * @param subject - prepared Session, or its read-only data.
	 * @returns the projection view, or `undefined`.
	 */
	function readUnit(projections, subject) {
		if (subject === undefined || subject === null) return undefined;
		if (typeof projections.getProjections === 'function') return unitOf(projections.getProjections(subject, REQUESTED_KEYS));
		if (typeof projections.snapshot === 'function') return unitOf(projections.snapshot(subject, REQUESTED_KEYS));
		return undefined;
	}

	/**
	 * Read one session's key-restricted projection view.
	 *
	 * Two host generations, one shape. The registry read face is what folds a
	 * key selection: `getProjections(subject, keys)` on the running host, its
	 * deprecated alias `snapshot(session, keys)` on the 0.2 line (the only face
	 * there). The subject differs too: `inspectSession(id, read)` hands a
	 * prepared Session to a synchronous getter on the 0.2 line, while the
	 * running host's `observeSession(id, { projectionMode: 'none' })` lease
	 * carries the exact cut as read-only data.
	 *
	 * Asking the lease for `projectionMode: 'all'` would fold every registered
	 * unit for the session — around forty on a stock host — while this page
	 * needs exactly one; it also fails the whole read as soon as one unrelated
	 * unit has stopped, where the key-restricted read reports only this unit.
	 * @param query - the sessionQuery service.
	 * @param id - session id.
	 * @returns the projection view, or `undefined`.
	 */
	async function readView(query, id) {
		// `sessionProjections` is a declared injection, so it is a plain property
		// of the plugin context (the same reason `ctx.webServer` is used directly).
		const projections = ctx.sessionProjections;
		const keyed = projections !== undefined && projections !== null
			&& (typeof projections.getProjections === 'function' || typeof projections.snapshot === 'function');
		if (keyed && typeof query.inspectSession === 'function') {
			return query.inspectSession(id, session => readUnit(projections, session));
		}
		if (typeof query.observeSession !== 'function') return undefined;
		// A host that must fold for us gets the old all-units lease; the running
		// one leaves the lease untouched and folds the one unit itself.
		const observation = await query.observeSession(id, { projectionMode: keyed ? 'none' : 'all' });
		try {
			// A lease that carries its cut as data lets this plugin fold one unit; a
			// lease that carries only precomputed projections is read as it is.
			if (keyed && observation?.data !== undefined) return readUnit(projections, observation.data);
			return unitOf(observation?.projections);
		} finally {
			release(observation);
		}
	}

	/**
	 * Observe one session's projection view within the observation deadline.
	 * @param query - the sessionQuery service.
	 * @param id - session id.
	 * @returns `{ ok: true, view }` or `{ ok: false }`.
	 */
	async function observeRecord(query, id) {
		const settled = await withDeadline(readView(query, id), observationTimeoutMs);
		if (settled.ok !== true) return { ok: false };
		return { ok: true, view: settled.value };
	}

	/**
	 * Enforce the client payload ceiling by dropping the smallest sessions' bands.
	 * @param sessions - session rows, newest aggregates.
	 * @returns whether any bands were dropped.
	 */
	function capBands(sessions) {
		let entries = 0;
		for (const session of sessions) {
			for (const model of session.models) entries += Object.keys(model.bands).length;
		}
		if (entries <= MAX_BAND_ENTRIES) return false;
		const ordered = [...sessions].sort((left, right) => left.total - right.total);
		for (const session of ordered) {
			if (entries <= MAX_BAND_ENTRIES) break;
			if (session.bandsOmitted) continue;
			for (const model of session.models) {
				entries -= Object.keys(model.bands).length;
				model.bands = {};
			}
			session.bandsOmitted = true;
		}
		return true;
	}

	/**
	 * Build one snapshot from the corpus and archive.
	 * @param options - `{ archived }`.
	 * @returns the snapshot value.
	 */
	async function build(options) {
		const includeArchived = options?.archived === true;
		const startedAt = Date.now();
		let partial = false;
		if (waitForRecovery !== null) {
			// The first snapshot after boot waits a bounded time for the initial
			// projection-cache backfill; a timeout is visible as `partial` and a
			// later ordinary read picks the recovered rows up.
			const waited = await withDeadline(Promise.resolve().then(waitForRecovery), recoveryWaitMs);
			if (waited.ok !== true) {
				partial = true;
				if (waited.error !== undefined) {
					ctx.logger?.warn?.(`usage-quota: waiting for the recovery sweep failed (${waited.error instanceof Error ? waited.error.message : String(waited.error)})`);
				}
			}
		}
		const query = ctx.get('sessionQuery');
		if (query === undefined) return { ok: false, error: 'unavailable' };
		let records;
		try {
			records = await query.listSessions();
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: listing sessions failed (${error instanceof Error ? error.message : String(error)})`);
			return { ok: false, error: 'listing-failed' };
		}
		const list = Array.isArray(records) ? records : [];
		const result = { sessions: [], excluded: [], modelMap: new Map(), dayMap: new Map() };
		const liveIds = new Set();
		for (const record of list) {
			const id = record?.header?.id;
			if (typeof id === 'string' && id !== '') liveIds.add(id);
		}
		let errors = 0;
		let stopped = false;
		let cursor = 0;
		const deadline = startedAt + buildBudgetMs;
		const floor = historyFloor(startedAt);
		/**
		 * One worker: claims the next record until the queue or the budget ends.
		 * A cached observation is folded without touching the host. Every fresh
		 * observation is cached only if no invalidation for that session (or a
		 * full invalidation) landed while it was in flight.
		 * @returns a promise resolving when the queue is drained.
		 */
		const worker = async () => {
			for (;;) {
				const index = cursor;
				cursor += 1;
				if (index >= list.length || stopped) return;
				if (Date.now() > deadline) {
					partial = true;
					return;
				}
				const record = list[index];
				if (record === null || typeof record !== 'object') continue;
				const id = record?.header?.id;
				if (typeof id !== 'string' || id === '') continue;
				const signature = signatureOf(record);
				const cached = cachedEntry(id, signature);
				if (cached !== undefined) {
					applyEntry(result, cached, floor);
					continue;
				}
				const startedAtRevision = liveRevision;
				const observed = await observeRecord(query, id);
				// The guard may have returned the snapshot while this observation
				// was in flight. Its result belongs to the frozen build, never to
				// the result already returned or memoized.
				if (stopped) return;
				if (observed.ok !== true) {
					errors += 1;
					partial = true;
					continue;
				}
				const row = sessionRowOf(id, observed.view, record.header, null, record.live === true);
				let entry;
				if (row === null) entry = { row: null, excluded: false };
				else if (isExcludedRow(row)) entry = { row, excluded: true };
				else if (row.total === 0) entry = { row: null, excluded: false };
				else entry = { row, excluded: false };
				entry.signature = signature;
				entry.version = startedAtRevision;
				const freshness = invalidatedAt.get(id);
				if (startedAtRevision >= globalInvalidatedAt && (freshness === undefined || startedAtRevision >= freshness)) {
					sessionCache.set(id, entry);
				}
				applyEntry(result, entry, floor);
			}
		};
		const work = Promise.all(Array.from({ length: Math.min(concurrency, list.length) }, worker));
		// Belt and braces over the per-observation deadlines: one promise that
		// never settles — whatever the reason — must not hold this response.
		let guardTimer;
		const guard = new Promise((resolve) => {
			guardTimer = setTimeout(() => resolve('timeout'), buildBudgetMs + buildGuardMs);
			if (typeof guardTimer.unref === 'function') guardTimer.unref();
		});
		const raced = await Promise.race([work.then(() => 'done'), guard]);
		clearTimeout(guardTimer);
		if (raced !== 'done') {
			// Stop the workers from folding or caching anything else. Any
			// observation they were awaiting resolves into this flag and is dropped.
			stopped = true;
			partial = true;
		}
		// Remove observations of sessions that no longer appear in the corpus.
		for (const id of [...sessionCache.keys()]) {
			if (liveIds.has(id)) continue;
			sessionCache.delete(id);
			invalidatedAt.delete(id);
		}

		// What the host archived is a question only the registry answers: an
		// archived session keeps its log and stays in the corpus, a deleted one is
		// gone. Tag the live rows first, then fold back what the archive remembers.
		const held = archivedIds();
		for (const row of result.sessions) {
			if (held.has(row.sessionId)) row.archived = true;
		}
		// Remember what the corpus just reported, then fold back the sessions the
		// corpus no longer has — that is what keeps archived or deleted sessions
		// counted after their log entry is gone. An archive that could not be read
		// is never treated as empty: the live view is still served, marked partial,
		// and a later read retries the load.
		let archiveReady = true;
		try {
			await archive.load();
		} catch (error) {
			archiveReady = false;
			partial = true;
			ctx.logger?.warn?.(`usage-quota: session archive unavailable (${error instanceof Error ? error.message : String(error)})`);
		}
		let recovered = 0;
		if (archiveReady) {
			if (result.sessions.length > 0 || result.excluded.length > 0) {
				const changed = archive.upsert([...result.sessions, ...result.excluded]);
				if (changed === 'changed') await archive.flush();
			}
			if (includeArchived) {
				// Every id the corpus listed is live, even when a warm row was not
				// selected: an archive record for one must never be presented as a
				// deleted stale copy.
				for (const [id, record] of Object.entries(archive.records())) {
					if (liveIds.has(id)) continue;
					const row = archivedRow(record, held.has(id), floor);
					if (isExcludedRow(row)) continue;
					result.sessions.push(row);
					recovered += 1;
					for (const model of row.models) {
						foldModel(result.modelMap, model, row.updatedAt);
						for (const [day, tokens] of Object.entries(model.days)) {
							result.dayMap.set(day, (result.dayMap.get(day) ?? 0) + tokens);
						}
					}
				}
			}
		}
		result.sessions.sort((left, right) => right.total - left.total);
		const bandsDropped = capBands(result.sessions);
		// Detach everything the returned value shares with the live accumulator:
		// a worker from an expired build can still be holding the old references,
		// and the returned snapshot must remain exactly as measured.
		const sessions = result.sessions.slice();
		const models = [...result.modelMap.values()]
			.sort((left, right) => right.total - left.total)
			.map(model => ({ ...model, days: { ...model.days } }));
		const totals = {
			uncachedInput: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total: 0,
			requests: 0,
			sessions: sessions.length,
			models: models.length,
		};
		for (const model of models) {
			totals.uncachedInput += model.uncachedInput;
			totals.output += model.output;
			totals.cacheRead += model.cacheRead;
			totals.cacheWrite += model.cacheWrite;
			totals.total += model.total;
			totals.requests += model.requests;
		}
		const days = [...result.dayMap.entries()]
			.map(([day, total]) => ({ day, total }))
			.sort((left, right) => (left.day < right.day ? -1 : left.day > right.day ? 1 : 0))
			.slice(-HISTORY_DAYS);
		// Build diagnostics stay in the log: the page is served to a client that
		// reads none of them, and a lean snapshot is what keeps the response small.
		ctx.logger?.info?.(
			`usage-quota: snapshot ${sessions.length} sessions, ${recovered} folded from the archive, `
			+ `${errors} read errors, ${Date.now() - startedAt}ms${partial ? ', partial' : ''}`,
		);
		return {
			ok: true,
			generatedAt: Date.now(),
			partial,
			bandsDropped,
			archived: includeArchived,
			timezone: timezoneOf(startedAt),
			totals,
			models,
			sessions,
			days,
		};
	}

	/**
	 * Read the snapshot, honoring the reuse window, the shortest rebuild
	 * interval, and the revisions the build started with.
	 * @param options - `{ force, archived }`; `archived` decides whether retired
	 * sessions are folded back in.
	 * @returns the snapshot value.
	 */
	async function read(options) {
		const force = options?.force === true;
		const key = options?.archived === true ? 'all' : 'live';
		const now = Date.now();
		const cached = memos.get(key);
		if (!force && cached !== undefined) {
			const fresh = now - cached.at < memoTtlMs;
			const tooSoon = now - lastBuildAt < minRebuildMs;
			// Recovery changes archived-only rows, so the archived view must not
			// wait out the live-event rebuild interval after a sweep wrote records.
			const archiveStale = key === 'all' && cached.archiveRevision !== archiveRevision;
			if (fresh && (!dirty || (tooSoon && !archiveStale))) return cached.value;
		}
		const running = inflight.get(key);
		if (running !== undefined) return running;
		const startedLive = liveRevision;
		const startedArchive = archiveRevision;
		const task = build(options)
			.then((value) => {
				lastBuildAt = Date.now();
				const liveSame = startedLive === liveRevision;
				const archiveSame = key !== 'all' || startedArchive === archiveRevision;
				if (liveSame && archiveSame) {
					memos.set(key, { at: lastBuildAt, value, archiveRevision: startedArchive });
				}
				if (liveSame && startedArchive === archiveRevision) dirty = false;
				return value;
			})
			.finally(() => {
				inflight.delete(key);
			});
		inflight.set(key, task);
		return task;
	}

	return { read, markDirty, markArchiveDirty };
}

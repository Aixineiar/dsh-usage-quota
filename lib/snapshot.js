/**
 * Corpus-wide token aggregation for the usage page.
 *
 * The page needs every session, not one: this module reads the logical session
 * corpus through `sessionQuery`, takes each session's `usageQuotaByModel`
 * projection, and folds the results into one snapshot. The projection cache is
 * what keeps this affordable — a cold session serves its checkpointed view, so
 * repeated refreshes do not refold every log.
 *
 * Three costs are held down here on purpose:
 *   - each session is read with a KEY-RESTRICTED projection read
 *     (`inspectSession` + `sessionProjections.snapshot(session, [key])`), so the
 *     host folds one client unit per session instead of every registered one,
 *   - a committed event only raises a dirty flag; the next read rebuilds once
 *     the shortest rebuild interval has passed, instead of every 12 s,
 *   - every observation and the build as a whole carry a deadline, so one
 *     stalled read can no longer hold a response (and the client's loading
 *     state) open forever.
 *
 * @module dsh-usage-quota/snapshot
 */

import { createArchiveStore } from './archive.js';
import { isExcludedRow } from './exclude.js';
import { dayOf, hostTimeZone, shiftDay } from './schedule.js';
import { PROJECTION_KEY } from './shared.js';
import { sessionRowOf } from './row.js';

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

/** Newest records considered, so one huge corpus cannot stall the page. */
const MAX_SESSIONS = 400;

/** Ceiling on total `(session × model)` hour-band entries carried to the client. */
const MAX_BAND_ENTRIES = 20_000;

/** Day entries carried to the client for the year calendar: 371 = 364 + week alignment. */
const MAX_DAYS = 371;

/** Oldest day the per-model line chart reads; older detail is not shipped. */
const CHART_DAYS = 30;

/** The one projection unit this module reads. */
const REQUESTED_KEYS = Object.freeze([PROJECTION_KEY]);

/**
 * Oldest day key the client still needs for its 30-day line chart.
 * @param now - epoch milliseconds.
 * @returns a `YYYY-MM-DD` key in the host's own day.
 */
function chartFloor(now) {
	return shiftDay(dayOf(now), -(CHART_DAYS - 1));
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
 * @returns `{ ok: true, value }`, or `{ ok: false }` when the deadline won.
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
 * @returns the session row.
 */
function archivedRow(record, archived) {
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
			days: model.days,
			bands: model.bands,
		})),
		days: record.days.map(entry => ({ day: entry.day, total: entry.total })),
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
 * @returns `{ read, markDirty }`.
 */
export function createSnapshotSource(ctx, sharedArchive) {
	const archive = sharedArchive ?? createArchiveStore(ctx);
	const memos = new Map();
	const inflight = new Map();
	/** Bumped by every committed event; a build started before it must not memoize. */
	let revision = 0;
	/** Whether a committed event has been folded since the last successful build. */
	let dirty = false;
	/** When the last build finished, for the shortest-rebuild-interval rule. */
	let lastBuildAt = 0;

	/**
	 * Record that the corpus changed. Memoized values stay in place — wiping
	 * them turned every streamed token into a full rebuild — and the next read
	 * decides whether enough time has passed to rebuild.
	 */
	function markDirty() {
		dirty = true;
		revision += 1;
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
	 * Aggregate one observation into the running result.
	 * @param record - corpus record.
	 * @param view - the session's projection view, or undefined.
	 * @param result - accumulator.
	 * @param floor - oldest day key carried to the client.
	 * @returns `true` when the row was counted.
	 */
	function accumulate(record, view, result, floor) {
		const row = sessionRowOf(record?.header?.id, view, record?.header, floor, record?.live === true);
		if (row === null) return false;
		if (isExcludedRow(row)) {
			// Keep the retired row in the observation so the archive can forget it;
			// a side chat must not survive in the "include deleted" view after its
			// live counterpart has stopped spending.
			result.excluded.push(row);
			return false;
		}
		// A session that has not spent a token is not usage: it would otherwise
		// sit in the session table as "0 tokens" and inflate the session count.
		// The archive applies the same rule, so both views agree.
		if (row.total === 0) return false;
		result.sessions.push(row);
		for (const model of row.models) foldModel(result.modelMap, model, row.updatedAt);
		for (const entry of row.days) {
			result.dayMap.set(entry.day, (result.dayMap.get(entry.day) ?? 0) + entry.total);
		}
		return true;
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
	 * deprecated alias `snapshot(session, keys)` on the 0.2 line (where it was
	 * the only face). The subject is what moved: `inspectSession(id, read)` used
	 * to hand a prepared Session to a synchronous getter, and the running host
	 * replaced it with `observeSession(id, { projectionMode: 'none' })`, whose
	 * lease carries the exact cut as read-only data.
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
	 * Observe one session and accumulate it.
	 * @param query - the sessionQuery service.
	 * @param record - corpus record.
	 * @param result - accumulator.
	 * @param floor - oldest day key carried to the client.
	 * @returns `'ok'`, `'skipped'` or `'failed'`.
	 */
	async function observeOne(query, record, result, floor) {
		const id = record?.header?.id;
		if (typeof id !== 'string' || id === '') return 'skipped';
		const settled = await withDeadline(readView(query, id), OBSERVATION_TIMEOUT_MS);
		if (settled.ok !== true) return 'failed';
		accumulate(record, settled.value, result, floor);
		return 'ok';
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
	 * Build one snapshot from scratch.
	 * @param options - `{ archived }`.
	 * @returns the snapshot value.
	 */
	async function build(options) {
		const includeArchived = options?.archived === true;
		const startedAt = Date.now();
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
		const truncated = list.length > MAX_SESSIONS;
		const selected = truncated ? list.slice(0, MAX_SESSIONS) : list;
		const result = { sessions: [], excluded: [], modelMap: new Map(), dayMap: new Map() };
		let errors = 0;
		let partial = truncated;
		let stopped = false;
		let cursor = 0;
		const deadline = startedAt + BUILD_BUDGET_MS;
		const floor = chartFloor(startedAt);
		/**
		 * One worker: claims the next record until the queue or the budget ends.
		 * @returns a promise resolving when the queue is drained.
		 */
		const worker = async () => {
			for (;;) {
				const index = cursor;
				cursor += 1;
				if (index >= selected.length || stopped) return;
				if (Date.now() > deadline) {
					partial = true;
					return;
				}
				const record = selected[index];
				if (record === null || typeof record !== 'object') continue;
				const outcome = await observeOne(query, record, result, floor);
				if (stopped) return;
				if (outcome === 'failed') {
					errors += 1;
					partial = true;
				}
			}
		};
		const work = Promise.all(Array.from({ length: Math.min(CONCURRENCY, selected.length) }, worker));
		// Belt and braces over the per-observation deadlines: one promise that
		// never settles — whatever the reason — must not hold this response.
		let guardTimer;
		const guard = new Promise((resolve) => {
			guardTimer = setTimeout(() => resolve('timeout'), BUILD_BUDGET_MS + BUILD_GUARD_MS);
			if (typeof guardTimer.unref === 'function') guardTimer.unref();
		});
		const raced = await Promise.race([work.then(() => 'done'), guard]);
		clearTimeout(guardTimer);
		if (raced !== 'done') {
			// Stop the workers from folding anything else while the result is
			// assembled below; anything they produce afterwards is dropped.
			stopped = true;
			partial = true;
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
		// counted after their log entry is gone.
		await archive.load();
		if (archive.upsert([...result.sessions, ...result.excluded]) === 'changed') await archive.flush();
		let recovered = 0;
		if (includeArchived) {
			const live = new Set(result.sessions.map(session => session.sessionId));
			for (const [id, record] of Object.entries(archive.records())) {
				if (live.has(id)) continue;
				const row = archivedRow(record, held.has(id));
				if (isExcludedRow(row)) continue;
				result.sessions.push(row);
				recovered += 1;
				for (const model of row.models) foldModel(result.modelMap, model, row.updatedAt);
				for (const entry of row.days) {
					result.dayMap.set(entry.day, (result.dayMap.get(entry.day) ?? 0) + entry.total);
				}
			}
		}
		result.sessions.sort((left, right) => right.total - left.total);
		const bandsDropped = capBands(result.sessions);
		const models = [...result.modelMap.values()].sort((left, right) => right.total - left.total);
		const totals = {
			uncachedInput: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total: 0,
			requests: 0,
			sessions: result.sessions.length,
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
			.slice(-MAX_DAYS);
		// Build diagnostics stay in the log: the page is served to a client that
		// reads none of them, and a lean snapshot is what keeps the response small.
		ctx.logger?.info?.(
			`usage-quota: snapshot ${result.sessions.length} sessions, ${recovered} folded from the archive, `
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
			sessions: result.sessions,
			days,
		};
	}

	/**
	 * Read the snapshot, honoring the reuse window, the shortest rebuild
	 * interval, and the revision the build started with.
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
			const fresh = now - cached.at < MEMO_TTL_MS;
			const tooSoon = now - lastBuildAt < MIN_REBUILD_MS;
			if (fresh && (!dirty || tooSoon)) return cached.value;
		}
		const running = inflight.get(key);
		if (running !== undefined) return running;
		const startedAt = revision;
		const task = build(options)
			.then((value) => {
				lastBuildAt = Date.now();
				// An event that landed mid-build makes this result one revision
				// stale; memoizing it would present old numbers as "just updated".
				if (startedAt === revision) {
					dirty = false;
					memos.set(key, { at: lastBuildAt, value });
				}
				return value;
			})
			.finally(() => {
				inflight.delete(key);
			});
		inflight.set(key, task);
		return task;
	}

	return { read, markDirty };
}

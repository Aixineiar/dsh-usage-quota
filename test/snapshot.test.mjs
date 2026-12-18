/**
 * Snapshot building: what is read, how often, and what happens when a session
 * never answers.
 *
 * These are the assertions that keep the three performance findings from
 * coming back: one projection unit per session, a shortest rebuild interval
 * instead of a rebuild per event, and a deadline on every observation.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createArchiveStore } from '../lib/archive.js';
import { createRecovery } from '../lib/recover.js';
import { dayOf, dayWindow } from '../lib/schedule.js';
import { createSnapshotSource } from '../lib/snapshot.js';
import { PROJECTION_KEY } from '../lib/shared.js';

/** Archive stub: the store has its own spec, this one only counts rows. */
function archiveStub() {
	const rows = [];
	return {
		rows,
		load: async () => {},
		upsert: (sessions) => {
			rows.push(...sessions);
			return 'unchanged';
		},
		flush: async () => true,
		records: () => ({}),
	};
}

/**
 * A projection view with one priced model.
 * @param total - token total.
 * @param title - session title.
 * @returns the view value.
 */
function view(total, title = 'a session') {
	return {
		title,
		createdAt: 1_700_000_000_000,
		cwd: '/tmp/project',
		route: { provider: 'p', model: 'm' },
		lastAt: 1_700_000_000_000,
		models: {
			'p\u0000m': {
				provider: 'p',
				model: 'm',
				uncachedInput: total,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				total,
				requests: 1,
				days: { '2026-11-13': total },
				bands: { 130: [total, 0, 0, 0] },
			},
		},
		days: { '2026-11-13': total },
	};
}

/**
 * Build a plugin context around a fixed corpus.
 *
 * The harness can present four host shapes:
 *   - the default: a prepared-session getter (`inspectSession`) over the keyed
 *     read face (`getProjections`), which is the 0.2 line,
 *   - `options.current`: no getter, so the read has to go through an
 *     `observeSession` lease and fold one key itself. That is the running host.
 *   - `options.legacyRead`: no `getProjections`, only the deprecated
 *     `snapshot(session, keys)` alias,
 *   - `options.lease`: neither face and no registry, the pre-keyed host, where
 *     the lease must fold every unit for us.
 * `options.inspect` and `options.observe` replace the getter or the lease
 * resolution, which is how a hanging observation is staged.
 * @param sessions - `[{ id, total, live }]`.
 * @param options - `{ current, legacyRead, lease, inspect, observe }`.
 * @returns `{ ctx, calls }` where `calls` records how the corpus was read.
 */
function harness(sessions, options = {}) {
	const calls = {
		list: 0,
		inspect: [],
		observe: [],
		observeModes: [],
		projectionKeys: [],
		snapshotKeys: [],
		subjects: [],
		disposed: 0,
	};
	const records = [];
	const totals = new Map();
	const views = new Map();
	/** @param session - `{ id, total, live, view, createdAt }`. */
	function addSession(session) {
		records.push({
			header: {
				id: session.id,
				createdAt: session.createdAt ?? 1_700_000_000_000,
				cwd: '/tmp/project',
				origin: null,
			},
			live: session.live !== false,
		});
		if (session.view !== undefined) views.set(session.id, session.view);
		else totals.set(session.id, session.total);
	}
	for (const session of sessions) addSession(session);
	/** @param id - session id. @returns the current projection view. */
	function viewOf(id) {
		return views.get(id) ?? view(totals.get(id));
	}
	const projections = {
		getProjections(subject, keys) {
			calls.projectionKeys.push(keys);
			calls.subjects.push(subject);
			return { asOfSeq: 1, values: { [PROJECTION_KEY]: viewOf(subject.id) } };
		},
		snapshot(session, keys) {
			calls.snapshotKeys.push(keys);
			return { asOfSeq: 1, values: { [PROJECTION_KEY]: viewOf(session.id) } };
		},
	};
	const query = {
		async listSessions() {
			calls.list += 1;
			return records;
		},
		async inspectSession(id, read) {
			calls.inspect.push(id);
			return options.inspect === undefined ? read({ id }) : options.inspect(id, read);
		},
		async observeSession(id, observationOptions) {
			calls.observe.push(id);
			calls.observeModes.push(observationOptions);
			if (options.observe !== undefined) return options.observe(id, observationOptions);
			return {
				data: { id },
				projections: { asOfSeq: 1, values: { [PROJECTION_KEY]: viewOf(id) } },
				dispose() {
					calls.disposed += 1;
				},
			};
		},
	};
	if (options.current === true || options.lease === true) delete query.inspectSession;
	if (options.legacyRead === true) delete projections.getProjections;
	const ctx = {
		logger: { info() {}, warn() {} },
		// A declared injection is a plain property of the plugin context.
		sessionProjections: options.lease === true ? undefined : projections,
		get(name) {
			if (name === 'workspaceRegistry') return { archivedSessionIds: [] };
			if (name === 'sessionProjections') return options.lease === true ? undefined : projections;
			if (name === 'sessionQuery') return query;
			return undefined;
		},
	};
	return {
		ctx,
		calls,
		addSession,
		removeSession(id) {
			const index = records.findIndex(record => record.header.id === id);
			if (index !== -1) records.splice(index, 1);
		},
		touchSession(id, updatedAt = 1_800_000_000_000) {
			const record = records.find(entry => entry.header.id === id);
			if (record !== undefined) record.updatedAt = updatedAt;
		},
		setTotal(id, total) {
			views.delete(id);
			totals.set(id, total);
		},
		setView(id, value) {
			views.set(id, value);
		},
	};
}

/**
 * Point `DSH_HOME` at a fresh temporary directory for one test.
 * @param t - test context.
 * @returns the directory.
 */
async function temporaryHome(t) {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-snapshot-'));
	const previous = process.env.DSH_HOME;
	process.env.DSH_HOME = home;
	t.after(async () => {
		if (previous === undefined) delete process.env.DSH_HOME;
		else process.env.DSH_HOME = previous;
		await rm(home, { recursive: true, force: true });
	});
	return home;
}

/**
 * A view covering one day map for a single model.
 * @param days - day keys, oldest first.
 * @param perDay - tokens per day.
 * @param title - session title.
 * @returns the view value.
 */
function historyView(days, perDay = 10, title = 'history session') {
	const dayMap = Object.fromEntries(days.map(day => [day, perDay]));
	const total = days.length * perDay;
	return {
		title,
		createdAt: 1_700_000_000_000,
		cwd: '/tmp/project',
		route: { provider: 'p', model: 'm' },
		lastAt: Date.now(),
		models: {
			'p\u0000m': {
				provider: 'p',
				model: 'm',
				uncachedInput: total,
				output: 0,
				cacheRead: 0,
				cacheWrite: 0,
				total,
				requests: days.length,
				days: dayMap,
				bands: {},
			},
		},
		days: dayMap,
	};
}

/**
 * A row shaped like an archive record.
 * @param id - session id.
 * @param total - archived total.
 * @returns the row.
 */
function archiveRow(id, total) {
	return {
		sessionId: id,
		title: `archived ${id}`,
		cwd: '/tmp/project',
		createdAt: 1_700_000_000_000,
		updatedAt: 1_700_000_000_000,
		models: [{
			key: 'p\u0000m',
			provider: 'p',
			model: 'm',
			uncachedInput: total,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total,
			requests: 1,
			days: { '2026-11-13': total },
			bands: { 130: [total, 0, 0, 0] },
		}],
		days: [{ day: '2026-11-13', total }],
		total,
		requests: 1,
	};
}

/**
 * Write one host-shaped projection-cache file for the recovery sweep.
 * @param cache - cache directory.
 * @param id - session id.
 * @param total - token total.
 */
async function writeProjectionCache(cache, id, total) {
	const value = historyView(['2026-11-13'], 10, `cached ${id}`);
	value.models['p\u0000m'].uncachedInput = total;
	value.models['p\u0000m'].total = total;
	value.days['2026-11-13'] = total;
	const payload = {
		version: 7,
		record: {
			identity: { formatVersion: 4, createdAt: 1_700_000_000_000, cwd: '/tmp/project', isSeeded: false, inheritedEventCount: 0 },
			rows: { [PROJECTION_KEY]: { ver: 3, seq: 10, val: value } },
		},
	};
	await writeFile(join(cache, `${id}.json`), JSON.stringify(payload), 'utf8');
}

/** @param ms - milliseconds. @returns a promise that resolves after the delay. */
function delay(ms) {
	return new Promise(resolve => setTimeout(resolve, ms));
}

test('the running host reads one unit per session through the observation lease', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 100 }, { id: 'b', total: 50 }], { current: true });
	const archive = archiveStub();
	const snapshot = createSnapshotSource(ctx, archive);
	const value = await snapshot.read({ archived: false });
	assert.equal(value.ok, true);
	assert.equal(value.totals.total, 150);
	assert.equal(value.totals.sessions, 2);
	assert.deepEqual(calls.inspect, [], 'the removed prepared-session getter must not be called');
	assert.deepEqual(calls.observe, ['a', 'b']);
	assert.deepEqual(calls.observeModes, [{ projectionMode: 'none' }, { projectionMode: 'none' }],
		'the lease must fold no unit of its own');
	assert.deepEqual(calls.projectionKeys, [[PROJECTION_KEY], [PROJECTION_KEY]]);
	assert.deepEqual(calls.snapshotKeys, [], 'the deprecated alias must not be used when getProjections exists');
	assert.deepEqual(calls.subjects, [{ id: 'a' }, { id: 'b' }], 'the unit is folded from the lease data');
	assert.equal(calls.disposed, 2, 'every lease is disposed');
	assert.equal(typeof value.timezone.name, 'string');
	assert.equal(typeof value.timezone.offsetMinutes, 'number');
	assert.equal(archive.rows.length, 2);
});

test('a prepared-session host still folds one unit through its getter', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 100 }, { id: 'b', total: 50 }]);
	const value = await createSnapshotSource(ctx, archiveStub()).read({ archived: false });
	assert.equal(value.totals.total, 150);
	assert.deepEqual(calls.inspect, ['a', 'b']);
	assert.deepEqual(calls.observe, []);
	assert.deepEqual(calls.projectionKeys, [[PROJECTION_KEY], [PROJECTION_KEY]]);
});

test('a host with only the deprecated snapshot face still folds one unit', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 10 }], { current: true, legacyRead: true });
	const value = await createSnapshotSource(ctx, archiveStub()).read({ archived: false });
	assert.equal(value.totals.total, 10);
	assert.deepEqual(calls.observe, ['a']);
	assert.deepEqual(calls.observeModes, [{ projectionMode: 'none' }]);
	assert.deepEqual(calls.snapshotKeys, [[PROJECTION_KEY]]);
	assert.deepEqual(calls.projectionKeys, []);
});

test('sessions without usage are not counted', async () => {
	const { ctx } = harness([{ id: 'a', total: 100 }, { id: 'empty', total: 0 }]);
	const snapshot = createSnapshotSource(ctx, archiveStub());
	const value = await snapshot.read({ archived: false });
	assert.equal(value.totals.sessions, 1);
	assert.deepEqual(value.sessions.map(session => session.sessionId), ['a']);
});

test('a lease that carries only projections is read as it is', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 10 }], {
		current: true,
		observe: async () => ({
			projections: { asOfSeq: 1, values: { [PROJECTION_KEY]: view(10) } },
			dispose() {},
		}),
	});
	const value = await createSnapshotSource(ctx, archiveStub()).read({ archived: false });
	assert.equal(value.totals.total, 10);
	assert.deepEqual(calls.observeModes, [{ projectionMode: 'none' }], 'the registry face still keeps the lease from folding');
});

test('a host without a keyed read still works through a lease', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 10 }], { lease: true });
	const snapshot = createSnapshotSource(ctx, archiveStub());
	const value = await snapshot.read({ archived: false });
	assert.equal(value.ok, true);
	assert.deepEqual(calls.observe, ['a']);
	assert.deepEqual(calls.inspect, []);
	assert.deepEqual(calls.observeModes, [{ projectionMode: 'all' }], 'a host that must fold for us is asked for every unit');
	assert.equal(value.totals.total, 10);
});

test('a lease is released even when the keyed read throws, and the build stays partial', async () => {
	let released = 0;
	const { ctx } = harness([{ id: 'a', total: 10 }], {
		current: true,
		observe: async (id) => ({
			data: { id },
			dispose() {
				released += 1;
			},
		}),
	});
	ctx.sessionProjections.getProjections = () => {
		throw new Error('boom');
	};
	const value = await createSnapshotSource(ctx, archiveStub()).read({ archived: false });
	assert.equal(released, 1, 'the lease owns the prepared cut, so it is released on the failure path too');
	assert.equal(value.partial, true);
	assert.equal(value.totals.sessions, 0);
});

test('the memo is reused, a committed event only rebuilds after the interval', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 10 }]);
	const snapshot = createSnapshotSource(ctx, archiveStub());
	const realNow = Date.now;
	let clock = 1_700_000_000_000;
	Date.now = () => clock;
	try {
		await snapshot.read({ archived: false });
		assert.equal(calls.list, 1);
		await snapshot.read({ archived: false });
		assert.equal(calls.list, 1, 'a fresh memo is served as-is');

		snapshot.markDirty();
		clock += 500;
		await snapshot.read({ archived: false });
		assert.equal(calls.list, 1, 'the shortest rebuild interval holds');

		clock += 3_000;
		await snapshot.read({ archived: false });
		assert.equal(calls.list, 2, 'past the interval the dirty flag rebuilds');

		await snapshot.read({ archived: false });
		assert.equal(calls.list, 2, 'and the new value is memoized');

		clock += 20_000;
		await snapshot.read({ archived: false });
		assert.equal(calls.list, 3, 'the reuse window still expires');
	} finally {
		Date.now = realNow;
	}
});

test('a build that started before an event does not memoize its stale value', async () => {
	let release;
	const gate = new Promise((resolve) => {
		release = resolve;
	});
	const { ctx, calls } = harness([{ id: 'a', total: 10 }], {
		inspect: async (id, read) => {
			await gate;
			return read({ id });
		},
	});
	const snapshot = createSnapshotSource(ctx, archiveStub());
	const first = snapshot.read({ archived: false });
	snapshot.markDirty();
	release();
	await first;
	await snapshot.read({ archived: false });
	assert.equal(calls.list, 2, 'the stale build was not memoized, so the next read rebuilds');
});

test('a hanging observation hits the injected observation deadline and returns a partial snapshot', async () => {
	const { ctx } = harness([{ id: 'hang', total: 10 }], {
		current: true,
		observe: () => new Promise(() => {}),
	});
	const snapshot = createSnapshotSource(ctx, archiveStub(), {
		observationTimeoutMs: 30,
		buildBudgetMs: 200,
		buildGuardMs: 50,
	});
	const started = Date.now();
	const value = await snapshot.read({ archived: false });
	const elapsed = Date.now() - started;
	assert.equal(value.ok, true);
	assert.equal(value.partial, true);
	assert.ok(elapsed < 1_000, `expected the injected observation deadline to fire quickly, took ${elapsed}ms`);
});

test('the build budget stops claiming new sessions and marks the result partial', async () => {
	const sessions = Array.from({ length: 12 }, (_, index) => ({ id: `b${index}`, total: 100 }));
	const { ctx } = harness(sessions, {
		current: true,
		observe: async (id) => {
			await delay(25);
			return { data: { id }, dispose() {} };
		},
	});
	const snapshot = createSnapshotSource(ctx, archiveStub(), {
		observationTimeoutMs: 1_000,
		buildBudgetMs: 35,
		buildGuardMs: 1_000,
		concurrency: 4,
	});
	const started = Date.now();
	const value = await snapshot.read({ archived: false });
	const elapsed = Date.now() - started;
	assert.equal(value.partial, true);
	assert.ok(value.sessions.length >= 4 && value.sessions.length < 12, `expected the budget to stop before all 12, saw ${value.sessions.length}`);
	assert.equal(value.sessions.length, value.totals.sessions);
	assert.equal(value.sessions.reduce((sum, session) => sum + session.total, 0), value.totals.total);
	assert.equal(value.models.reduce((sum, model) => sum + model.total, 0), value.totals.total);
	assert.ok(elapsed < 1_000, `the build budget must stop far before the guard, took ${elapsed}ms`);
});

test('force bypasses both the memo and the interval', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 10 }]);
	const snapshot = createSnapshotSource(ctx, archiveStub());
	await snapshot.read({ archived: false });
	await snapshot.read({ archived: false, force: true });
	assert.equal(calls.list, 2);
});

test('200 days of history survive the snapshot and an archive upsert', async (t) => {
	await temporaryHome(t);
	const days = dayWindow(dayOf(Date.now()), 200);
	const { ctx, setView } = harness([{ id: 'history', view: historyView(days) }]);
	const archive = createArchiveStore({ logger: { warn() {}, info() {} } });
	const snapshot = createSnapshotSource(ctx, archive);

	const value = await snapshot.read({ archived: false });
	assert.equal(value.days.length, 200, 'snapshot-level day history keeps the whole year');
	assert.equal(value.days[0].day, days[0], 'the oldest day is still shipped');
	const row = value.sessions.find(session => session.sessionId === 'history');
	assert.ok(row !== undefined);
	assert.equal(Object.hasOwn(row, 'days'), false, 'per-session wire rows do not repeat the day history');
	assert.equal(Object.keys(row.models[0].days).length, 200, 'model day history is not cut to the 30-day chart window');
	assert.equal(Object.keys(archive.records().history.models[0].days).length, 200);
	assert.equal(archive.records().history.days.length, 200, 'the archive record still keeps its row-level day summary');

	const raisedDays = dayWindow(dayOf(Date.now()), 200);
	const raisedView = historyView(raisedDays, 15);
	setView('history', raisedView);
	snapshot.markDirty('history');
	const updated = await snapshot.read({ archived: false, force: true });
	assert.equal(updated.days.length, 200);
	assert.equal(Object.keys(updated.sessions[0].models[0].days).length, 200);
	assert.equal(Object.keys(archive.records().history.models[0].days).length, 200, 'a total increase must not shrink archived history');
	assert.equal(archive.records().history.days.length, 200);
	assert.equal(archive.records().history.total, 3000);
});

test('450 live sessions are all counted and never relabelled as deleted', async (t) => {
	await temporaryHome(t);
	const sessions = Array.from({ length: 450 }, (_, index) => ({
		id: `s${index}`,
		total: 1000 + index,
		live: true,
	}));
	const archive = createArchiveStore({ logger: { warn() {}, info() {} } });
	await archive.load();
	archive.upsert(sessions.map(session => archiveRow(session.id, 1)));
	await archive.flush();
	const seeded = structuredClone(archive.records());
	assert.equal(Object.keys(seeded).length, 450);

	const { ctx, calls } = harness(sessions, { current: true });
	const snapshot = createSnapshotSource(ctx, archive);
	const value = await snapshot.read({ archived: true });
	const expectedTotal = sessions.reduce((sum, session) => sum + session.total, 0);

	assert.equal(value.totals.sessions, 450, 'all live sessions, not just the newest 400');
	assert.equal(value.sessions.length, 450);
	assert.equal(value.totals.total, expectedTotal, 'the overflow sessions are not replaced by stale archive values');
	assert.equal(value.sessions.reduce((sum, session) => sum + session.total, 0), expectedTotal);
	assert.equal(calls.observe.length, 450, 'every live session is observed for its current numbers');
	assert.equal(value.partial, false, 'a large live corpus is no longer reported as an incomplete read');
	for (const session of value.sessions) {
		assert.equal(session.live, true, `${session.sessionId} is still live`);
		assert.notEqual(session.deleted, true, `${session.sessionId} must not be labelled deleted`);
		assert.equal(session.archived, undefined);
		assert.equal(Object.hasOwn(session, 'days'), false);
	}

	const archivedIds = archive.records();
	assert.equal(archivedIds['s449'].total, 1449, 'the oldest live session keeps its fresh total in the archive');
});

test('more than 400 live sessions are complete on a first run with no archive yet', async (t) => {
	await temporaryHome(t);
	const sessions = Array.from({ length: 450 }, (_, index) => ({ id: `n${index}`, total: 10 + index, live: true }));
	const { ctx } = harness(sessions);
	const snapshot = createSnapshotSource(ctx, archiveStub());
	const value = await snapshot.read({ archived: true });
	assert.equal(value.sessions.length, 450, 'no silent truncation on a first run');
	assert.equal(value.totals.sessions, 450);
	assert.equal(value.totals.total, sessions.reduce((sum, session) => sum + session.total, 0));
	assert.equal(value.partial, false);
});

test('a guard timeout detaches the returned snapshot from workers that finish late', async () => {
	let releaseLate;
	const lateGate = new Promise((resolve) => {
		releaseLate = resolve;
	});
	let started = 0;
	const sessions = Array.from({ length: 12 }, (_, index) => ({ id: `g${index}`, total: 100 }));
	const { ctx } = harness(sessions, {
		current: true,
		observe: async (id) => {
			const call = started;
			started += 1;
			if (call < 8) await delay(5);
			else await lateGate;
			return { data: { id }, dispose() {} };
		},
	});
	const snapshot = createSnapshotSource(ctx, archiveStub(), {
		observationTimeoutMs: 1_000,
		buildBudgetMs: 100,
		buildGuardMs: 20,
		concurrency: 4,
	});
	const releaseTimer = setTimeout(releaseLate, 160);
	let returned;
	try {
		returned = await snapshot.read({ archived: false });
	} finally {
		clearTimeout(releaseTimer);
	}
	assert.equal(returned.partial, true);
	assert.equal(returned.sessions.length, returned.totals.sessions, 'the returned view is internally consistent');
	assert.equal(returned.sessions.reduce((sum, session) => sum + session.total, 0), returned.totals.total);
	assert.equal(returned.models.reduce((sum, model) => sum + model.total, 0), returned.totals.total);
	const before = JSON.stringify(returned);

	releaseLate();
	await delay(80);
	assert.equal(JSON.stringify(returned), before, 'late workers must not mutate the returned/memoized object');
	const memo = await snapshot.read({ archived: false });
	assert.equal(memo, returned, 'the partial snapshot stays the fresh memo until a rebuild is due');
	assert.equal(JSON.stringify(memo), before);

	const full = await snapshot.read({ archived: false, force: true });
	assert.equal(full.totals.sessions, 12, 'a subsequent complete build sees every session');
	assert.equal(full.totals.total, 1200);
	assert.equal(full.sessions.length, full.totals.sessions);
});

test('an archive sweep that finishes late refreshes an already memoized snapshot on an ordinary read', async (t) => {
	const home = await temporaryHome(t);
	const cache = join(home, 'storages', 'session_projcache', 'sessions');
	await mkdir(cache, { recursive: true });
	await Promise.all(Array.from({ length: 200 }, (_, index) => writeProjectionCache(cache, `deleted-${index}`, 10 + index)));
	const logger = { warn() {}, info() {} };
	const { ctx } = harness([{ id: 'live', total: 500, live: true }]);
	const archive = createArchiveStore(logger);
	let snapshot;
	const recovery = createRecovery(ctx, archive, {
		onSweepComplete: (written) => {
			if (written > 0) snapshot.markArchiveDirty();
		},
	});
	snapshot = createSnapshotSource(ctx, archive, {
		waitForRecovery: () => recovery.waitForFirstSweep(),
		recoveryWaitMs: 2_000,
	});

	const first = await snapshot.read({ archived: true });
	assert.equal(first.totals.sessions, 1, 'the live session is served before the first sweep starts');
	await recovery.sweep();
	const after = await snapshot.read({ archived: true });
	assert.notEqual(after, first, 'the recovery completion invalidates the memo without force');
	assert.equal(after.totals.sessions, 201);
	assert.equal(after.partial, false);
	assert.equal(after.sessions.filter(session => session.sessionId.startsWith('deleted-')).length, 200);
});

test('the first snapshot waits for the initial sweep so it includes the backfill', async (t) => {
	const home = await temporaryHome(t);
	const cache = join(home, 'storages', 'session_projcache', 'sessions');
	await mkdir(cache, { recursive: true });
	await Promise.all(Array.from({ length: 150 }, (_, index) => writeProjectionCache(cache, `deleted-${index}`, 10 + index)));
	const logger = { warn() {}, info() {} };
	const { ctx } = harness([{ id: 'live', total: 500, live: true }]);
	const archive = createArchiveStore(logger);
	let snapshot;
	const recovery = createRecovery(ctx, archive, {
		onSweepComplete: (written) => {
			if (written > 0) snapshot.markArchiveDirty();
		},
	});
	snapshot = createSnapshotSource(ctx, archive, {
		waitForRecovery: () => recovery.waitForFirstSweep(),
		recoveryWaitMs: 3_000,
	});

	const sweep = recovery.sweep();
	const first = await snapshot.read({ archived: true });
	await sweep;
	assert.equal(first.totals.sessions, 151, 'the first read is held for the bounded backfill');
	assert.equal(first.partial, false);
	assert.equal(first.sessions.filter(session => session.sessionId.startsWith('deleted-')).length, 150);
});

test('a first snapshot marks itself partial when the recovery wait expires and refreshes later', async () => {
	let releaseWait;
	const waitGate = new Promise((resolve) => {
		releaseWait = resolve;
	});
	const { ctx, calls } = harness([{ id: 'live', total: 500, live: true }], { current: true });
	const archive = archiveStub();
	const snapshot = createSnapshotSource(ctx, archive, {
		waitForRecovery: () => waitGate,
		recoveryWaitMs: 20,
		buildBudgetMs: 500,
		buildGuardMs: 100,
		observationTimeoutMs: 500,
	});
	const first = await snapshot.read({ archived: true });
	assert.equal(first.partial, true, 'a bounded wait that expired is visible to the client');
	assert.equal(first.totals.sessions, 1);
	releaseWait();
	await delay(0);
	snapshot.markArchiveDirty();
	const after = await snapshot.read({ archived: true });
	assert.notEqual(after, first);
	assert.equal(after.partial, false);
	assert.equal(calls.list, 2, 'the archive change bypasses the shortest rebuild interval');
	assert.equal(calls.observe.length, 1, 'the unchanged live session is served from the observation cache');
});

test('unchanged sessions reuse their observation across rebuilds; changed and new ones are reread', async () => {
	const sessions = Array.from({ length: 400 }, (_, index) => ({ id: `c${index}`, total: 10, live: true }));
	const { ctx, calls, setTotal, addSession, removeSession, touchSession } = harness(sessions, { current: true });
	const snapshot = createSnapshotSource(ctx, archiveStub(), { minRebuildMs: 0 });
	const first = await snapshot.read({ archived: false });
	assert.equal(first.totals.sessions, 400);
	assert.equal(calls.observe.length, 400);

	setTotal('c0', 75);
	snapshot.markDirty('c0');
	const second = await snapshot.read({ archived: false });
	assert.equal(calls.observe.length, 401, 'only the changed session is observed again');
	assert.equal(calls.observe.at(-1), 'c0');
	assert.equal(second.totals.total, first.totals.total + 65);
	assert.equal(second.sessions.find(session => session.sessionId === 'c0').total, 75);
	assert.equal(second.sessions.length, 400);

	addSession({ id: 'new', total: 55, live: true });
	snapshot.markDirty('new');
	const third = await snapshot.read({ archived: false });
	assert.equal(calls.observe.length, 402);
	assert.equal(calls.observe.at(-1), 'new');
	assert.equal(third.totals.sessions, 401);
	assert.equal(third.totals.total, second.totals.total + 55);
	assert.equal(third.sessions.find(session => session.sessionId === 'new').total, 55);

	removeSession('c399');
	snapshot.markDirty('c399');
	const fourth = await snapshot.read({ archived: false });
	assert.equal(fourth.totals.sessions, 400, 'a removed session leaves the corpus without being re-observed');
	assert.equal(fourth.sessions.some(session => session.sessionId === 'c399'), false);
	assert.equal(calls.observe.length, 402, 'removal does not observe the already-gone session');

	touchSession('c1');
	snapshot.markArchiveDirty();
	const fifth = await snapshot.read({ archived: false });
	assert.equal(calls.observe.length, 403, 'a changed corpus-record signature invalidates just that session');
	assert.equal(calls.observe.at(-1), 'c1');
	assert.equal(fifth.totals.sessions, 400);
	assert.equal(fifth.totals.total, fourth.totals.total);
});

test('a snapshot stays available with live rows and partial when the archive cannot be read', async (t) => {
	const home = await temporaryHome(t);
	const path = join(home, 'storages', 'usage-quota-archive.jsonl');
	const seed = createArchiveStore({ logger: { warn() {}, info() {} } });
	await seed.load();
	seed.upsert([archiveRow('gone', 77)]);
	await seed.flush();
	const archive = createArchiveStore({ logger: { warn() {}, info() {} } });
	const { ctx } = harness([{ id: 'live', total: 10, live: true }]);
	const snapshot = createSnapshotSource(ctx, archive);
	const originalReadFile = fs.readFile;
	let injected = 0;
	fs.readFile = async (file, ...rest) => {
		if (String(file) === path && injected === 0) {
			injected += 1;
			const error = new Error('injected EIO');
			error.code = 'EIO';
			throw error;
		}
		return originalReadFile.call(fs, file, ...rest);
	};
	syncBuiltinESMExports();
	let first;
	try {
		first = await snapshot.read({ archived: true });
	} finally {
		fs.readFile = originalReadFile;
		syncBuiltinESMExports();
	}
	assert.equal(injected, 1);
	assert.equal(first.ok, true, 'the live view is still served when the archive is unreadable');
	assert.equal(first.partial, true);
	assert.equal(first.totals.sessions, 1);
	assert.equal(first.sessions[0].sessionId, 'live');
	const second = await snapshot.read({ archived: true, force: true });
	assert.equal(second.ok, true);
	assert.equal(second.partial, false, 'a later build retries the archive successfully');
	assert.equal(second.totals.sessions, 2);
	assert.equal(second.sessions.find(session => session.sessionId === 'gone').total, 77);
});

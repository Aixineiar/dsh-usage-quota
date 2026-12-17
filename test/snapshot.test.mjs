/**
 * Snapshot building: what is read, how often, and what happens when a session
 * never answers.
 *
 * These are the assertions that keep the three performance findings from
 * coming back: one projection unit per session, a shortest rebuild interval
 * instead of a rebuild per event, and a deadline on every observation.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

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
	const records = sessions.map(session => ({
		header: { id: session.id, createdAt: 1_700_000_000_000, cwd: '/tmp/project', origin: null },
		live: session.live !== false,
	}));
	const totals = new Map(sessions.map(session => [session.id, session.total]));
	const projections = {
		getProjections(subject, keys) {
			calls.projectionKeys.push(keys);
			calls.subjects.push(subject);
			return { asOfSeq: 1, values: { [PROJECTION_KEY]: view(totals.get(subject.id)) } };
		},
		snapshot(session, keys) {
			calls.snapshotKeys.push(keys);
			return { asOfSeq: 1, values: { [PROJECTION_KEY]: view(totals.get(session.id)) } };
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
				projections: { asOfSeq: 1, values: { [PROJECTION_KEY]: view(totals.get(id)) } },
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
	return { ctx, calls };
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

test('a hanging observation returns a partial snapshot instead of hanging forever', async () => {
	const { ctx } = harness([{ id: 'hang', total: 10 }], {
		current: true,
		observe: () => new Promise(() => {}),
	});
	const snapshot = createSnapshotSource(ctx, archiveStub());
	const started = Date.now();
	const value = await snapshot.read({ archived: false });
	const elapsed = Date.now() - started;
	assert.equal(value.ok, true);
	assert.equal(value.partial, true);
	assert.ok(elapsed < 9_000, `expected the observation deadline to fire, took ${elapsed}ms`);
});

test('force bypasses both the memo and the interval', async () => {
	const { ctx, calls } = harness([{ id: 'a', total: 10 }]);
	const snapshot = createSnapshotSource(ctx, archiveStub());
	await snapshot.read({ archived: false });
	await snapshot.read({ archived: false, force: true });
	assert.equal(calls.list, 2);
});

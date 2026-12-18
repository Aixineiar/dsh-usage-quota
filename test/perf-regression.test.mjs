/**
 * Host-side scale, payload and recovery budgets.
 *
 * These cases use synthesized corpora in OS temporary directories. The wall
 * clock limits are deliberately generous and can be raised on a slow machine
 * with `UQ_PERF_BUILD_BUDGET_MS`, `UQ_PERF_ARCHIVE_BUDGET_MS`,
 * `UQ_PERF_RECOVERY_BUDGET_MS`, `UQ_PERF_PAYLOAD_BYTES` and
 * `UQ_PERF_ARCHIVE_BYTES`; call-count and payload-structure assertions carry
 * the real regression signal.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';

import { createArchiveStore } from '../lib/archive.js';
import { createRecovery } from '../lib/recover.js';
import { dayOf, dayWindow, shiftDay } from '../lib/schedule.js';
import { PROJECTION_KEY } from '../lib/shared.js';
import { createSnapshotSource } from '../lib/snapshot.js';

const logger = { warn() {}, info() {} };

/** @param name - environment variable. @param fallback - default. @returns a positive numeric budget. */
function budget(name, fallback) {
	const raw = process.env[name];
	const value = Number(raw);
	return raw !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

const BUILD_BUDGET_MS = budget('UQ_PERF_BUILD_BUDGET_MS', 6_000);
const ARCHIVE_BUDGET_MS = budget('UQ_PERF_ARCHIVE_BUDGET_MS', 6_000);
const RECOVERY_BUDGET_MS = budget('UQ_PERF_RECOVERY_BUDGET_MS', 10_000);
const PAYLOAD_BUDGET_BYTES = budget('UQ_PERF_PAYLOAD_BYTES', 9 * 1024 * 1024);
const ARCHIVE_BUDGET_BYTES = budget('UQ_PERF_ARCHIVE_BYTES', 12 * 1024 * 1024);

/**
 * Point DSH_HOME at a fresh temporary directory for one test.
 * @param t - test context.
 * @returns the directory.
 */
async function temporaryHome(t) {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-perf-'));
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
 * A synthesized projection view with a configurable model/day/band shape.
 * @param id - session id.
 * @param total - per-model token total.
 * @param shape - `{ days, models, bands }`.
 * @returns the view.
 */
function makeView(id, total, shape) {
	const models = {};
	for (let m = 0; m < shape.models; m += 1) {
		const days = {};
		for (const day of shape.days) days[day] = 1;
		const bands = {};
		for (let b = 0; b < shape.bands; b += 1) bands[String(120 + b)] = [1, 0, 0, 0];
		models[`prov${m}\u0000model${m}`] = {
			provider: `prov${m}`,
			model: `model${m}`,
			uncachedInput: total,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total,
			requests: 1,
			days,
			bands,
		};
	}
	return {
		title: `perf ${id}`,
		createdAt: 1_700_000_000_000,
		cwd: '/tmp/perf',
		route: { provider: 'prov0', model: 'model0' },
		lastAt: 1_700_000_000_000,
		models,
	};
}

/**
 * A minimal host context whose every session is read through the observation
 * lease (the running-host path) and whose observation count is recorded.
 * @param specs - `[{ id, total }]`.
 * @param shape - view shape.
 * @returns `{ ctx, stats, setTotal }`.
 */
function performanceHost(specs, shape) {
	const views = new Map(specs.map(spec => [spec.id, makeView(spec.id, spec.total, shape)]));
	const records = specs.map(spec => ({
		header: { id: spec.id, createdAt: 1_700_000_000_000, cwd: '/tmp/perf', origin: null },
		live: true,
	}));
	const stats = { list: 0, observe: 0 };
	const projections = {
		getProjections(subject, keys) {
			assert.deepEqual(keys, [PROJECTION_KEY]);
			return { asOfSeq: 1, values: { [PROJECTION_KEY]: views.get(subject.id) } };
		},
	};
	const query = {
		async listSessions() {
			stats.list += 1;
			return records;
		},
		async observeSession(id) {
			stats.observe += 1;
			await Promise.resolve();
			return { data: { id }, dispose() {} };
		},
	};
	const ctx = {
		logger,
		sessionProjections: projections,
		get(name) {
			if (name === 'workspaceRegistry') return { archivedSessionIds: [] };
			if (name === 'sessionProjections') return projections;
			if (name === 'sessionQuery') return query;
			return undefined;
		},
	};
	return {
		ctx,
		stats,
		setTotal(id, total) {
			views.set(id, makeView(id, total, shape));
		},
	};
}

/** @param id - session id. @param total - token total. @param updatedAt - last activity. @returns a bulk archive row. */
function bulkRow(id, total, updatedAt) {
	const days = {};
	for (let day = 0; day < 30; day += 1) days[`2026-11-${String(day + 1).padStart(2, '0')}`] = 1;
	return {
		sessionId: id,
		title: `bulk ${id}`,
		cwd: '/tmp/perf',
		createdAt: updatedAt,
		updatedAt,
		origin: null,
		parentSessionId: null,
		total,
		requests: 1,
		models: [0, 1].map(index => ({
			key: `prov${index}\u0000model${index}`,
			provider: `prov${index}`,
			model: `model${index}`,
			uncachedInput: total,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total,
			requests: 1,
			days,
			bands: { 130: [1, 0, 0, 1] },
		})),
	};
}

/** @param id - archived session id. @param total - archived token total. @returns an archive row. */
function archivedOnlyRow(id, total) {
	return {
		sessionId: id,
		title: `archived ${id}`,
		cwd: '/tmp/perf',
		createdAt: 1_700_000_000_000,
		updatedAt: 1_700_000_000_000,
		origin: null,
		parentSessionId: null,
		total,
		requests: 1,
		models: [{
			key: 'prov0\u0000model0',
			provider: 'prov0',
			model: 'model0',
			uncachedInput: total,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total,
			requests: 1,
			days: { '2026-11-13': total },
			bands: {},
		}],
	};
}

/**
 * Write one host-shaped projection cache file.
 * @param cache - cache directory.
 * @param id - session id.
 * @param total - token total.
 */
async function writeCache(cache, id, total) {
	const view = makeView(id, total, { days: ['2026-11-13'], models: 1, bands: 0 });
	const payload = {
		version: 7,
		record: {
			identity: { formatVersion: 4, createdAt: 1_700_000_000_000, cwd: '/tmp/perf', isSeeded: false, inheritedEventCount: 0 },
			rows: { [PROJECTION_KEY]: { ver: 3, seq: 10, val: view } },
		},
	};
	await writeFile(join(cache, `${id}.json`), JSON.stringify(payload), 'utf8');
}

test('400 multi-model 371-day sessions build within the observation, time and payload budgets', async (t) => {
	await temporaryHome(t);
	const dayKeys = dayWindow(dayOf(Date.now()), 371);
	const shape = { days: dayKeys, models: 2, bands: 30 };
	const specs = Array.from({ length: 400 }, (_, index) => ({
		id: `perf-${index}`,
		total: 1_000 + index,
	}));
	const { ctx, stats, setTotal } = performanceHost(specs, shape);
	const archive = createArchiveStore(logger);
	await archive.load();
	archive.upsert([archivedOnlyRow('archived-only', 500_000)]);
	await archive.flush();
	const snapshot = createSnapshotSource(ctx, archive, { minRebuildMs: 0 });

	const started = performance.now();
	const value = await snapshot.read({ archived: true });
	const coldMs = performance.now() - started;
	assert.equal(value.ok, true);
	assert.equal(value.partial, false);
	assert.equal(stats.list, 1);
	assert.equal(stats.observe, 400, 'one observation per session on the cold build');
	assert.equal(value.totals.sessions, 401, '400 live sessions plus the archived-only record');
	const liveTotal = specs.reduce((sum, spec) => sum + spec.total * 2, 0);
	assert.equal(value.totals.total, liveTotal + 500_000, 'archive fold and live rows both reach the totals');
	assert.equal(value.sessions.length, value.totals.sessions);
	assert.ok(dayKeys.every(day => day in value.sessions.find(session => session.sessionId === 'perf-0').models[0].days));
	assert.ok(value.days.length <= 371);
	assert.ok(coldMs < BUILD_BUDGET_MS, `cold build took ${coldMs.toFixed(1)}ms (budget ${BUILD_BUDGET_MS}ms)`);

	const payload = JSON.stringify(value);
	assert.ok(payload.length <= PAYLOAD_BUDGET_BYTES, `payload ${payload.length} chars exceeds ${PAYLOAD_BUDGET_BYTES}`);
	for (const session of value.sessions) {
		assert.equal(Object.hasOwn(session, 'days'), false, 'per-session wire rows do not carry the redundant days array');
	}
	assert.equal(value.bandsDropped, true, '24k band entries are capped to the 20k client ceiling');
	let entries = 0;
	let omitted = 0;
	for (const session of value.sessions) {
		if (session.bandsOmitted) omitted += 1;
		for (const model of session.models) entries += Object.keys(model.bands).length;
	}
	assert.ok(omitted > 0 && omitted < 400);
	assert.ok(entries <= 20_000, `capped band entries: ${entries}`);
	const liveRows = value.sessions.filter(session => session.sessionId.startsWith('perf-'));
	const kept = liveRows.filter(session => !session.bandsOmitted);
	const dropped = liveRows.filter(session => session.bandsOmitted);
	assert.ok(kept.length > 0 && dropped.length > 0);
	assert.ok(Math.min(...kept.map(session => session.total)) > Math.max(...dropped.map(session => session.total)),
		'only the smallest sessions lose bands');

	stats.observe = 0;
	stats.list = 0;
	setTotal('perf-0', 9_999);
	snapshot.markDirty('perf-0');
	const dirtyStarted = performance.now();
	const updated = await snapshot.read({ archived: true });
	const dirtyMs = performance.now() - dirtyStarted;
	assert.equal(stats.list, 1);
	assert.equal(stats.observe, 1, 'a dirty rebuild observes only the changed session');
	assert.equal(updated.totals.total, value.totals.total - 1_000 * 2 + 9_999 * 2);
	assert.equal(updated.sessions.find(session => session.sessionId === 'perf-0').total, 9_999 * 2);
	assert.ok(updated.days.length > 0);
	assert.ok(dirtyMs < BUILD_BUDGET_MS, `dirty rebuild took ${dirtyMs.toFixed(1)}ms (budget ${BUILD_BUDGET_MS}ms)`);
	const updatedPayload = JSON.stringify(updated);
	assert.ok(updatedPayload.length <= PAYLOAD_BUDGET_BYTES, `updated payload ${updatedPayload.length} chars exceeds ${PAYLOAD_BUDGET_BYTES}`);
	// Nothing below the history floor is shipped as a model day bucket.
	const floor = shiftDay(dayOf(Date.now()), -370);
	for (const session of value.sessions) {
		if (session.sessionId === 'archived-only') continue;
		for (const model of session.models) assert.ok(Object.keys(model.days).every(day => day >= floor));
	}
});

test('a 600-session live corpus is complete and stays within the build budget', async (t) => {
	await temporaryHome(t);
	const shape = { days: [dayOf(Date.now())], models: 1, bands: 2 };
	const specs = Array.from({ length: 600 }, (_, index) => ({ id: `wide-${index}`, total: 100 + index }));
	const { ctx, stats } = performanceHost(specs, shape);
	const archive = createArchiveStore(logger);
	const snapshot = createSnapshotSource(ctx, archive);
	const started = performance.now();
	const value = await snapshot.read({ archived: true });
	const elapsed = performance.now() - started;
	assert.equal(value.partial, false);
	assert.equal(stats.list, 1);
	assert.equal(stats.observe, 600, 'the corpus is not silently cut at 400');
	assert.equal(value.sessions.length, 600);
	assert.equal(value.totals.sessions, 600);
	assert.equal(value.totals.total, specs.reduce((sum, spec) => sum + spec.total, 0));
	assert.ok(value.sessions.every(session => session.live === true && session.deleted !== true));
	assert.ok(elapsed < BUILD_BUDGET_MS, `600-session build took ${elapsed.toFixed(1)}ms (budget ${BUILD_BUDGET_MS}ms)`);
});

test('a 4000-record archive prunes to the newest 4000, appends a single update and compacts under budget', async (t) => {
	const home = await temporaryHome(t);
	const path = join(home, 'storages', 'usage-quota-archive.jsonl');
	const archive = createArchiveStore(logger);
	await archive.load();
	const base = 1_700_000_000_000;
	const rows = Array.from({ length: 4050 }, (_, index) => bulkRow(`bulk-${index}`, 1_000 + index, base + index));
	archive.upsert(rows);
	const seedStarted = performance.now();
	assert.equal(await archive.flush(), true);
	const seedMs = performance.now() - seedStarted;
	const seeded = await readFile(path, 'utf8');
	const seedLines = seeded.trim().split('\n').length;
	assert.equal(seedLines, 4000, '4050 records compact to the archive ceiling');
	assert.equal(Object.keys(archive.records()).length, 4000);
	assert.equal(archive.records()['bulk-0'], undefined, 'the oldest session is pruned');
	assert.equal(archive.records()['bulk-4049'].total, 5049);
	assert.ok(Buffer.byteLength(seeded, 'utf8') <= ARCHIVE_BUDGET_BYTES, 'archive record shape stays within its byte ceiling');
	assert.ok(seedMs < ARCHIVE_BUDGET_MS, `4000-record compaction took ${seedMs.toFixed(1)}ms (budget ${ARCHIVE_BUDGET_MS}ms)`);

	archive.upsert([bulkRow('bulk-4049', 99_999, base + 10_000)]);
	const appendStarted = performance.now();
	assert.equal(await archive.flush(), true);
	const appendMs = performance.now() - appendStarted;
	const appended = await readFile(path, 'utf8');
	assert.ok(appended.startsWith(seeded), 'a single update is appended, not rewritten through the whole 4000-record file');
	assert.equal(appended.trim().split('\n').length, 4001);
	assert.ok(Buffer.byteLength(appended, 'utf8') - Buffer.byteLength(seeded, 'utf8') < 8_192, 'one update adds one record, not a full-file rewrite');
	assert.ok(appendMs < ARCHIVE_BUDGET_MS, `single append took ${appendMs.toFixed(1)}ms (budget ${ARCHIVE_BUDGET_MS}ms)`);

	archive.upsert(Array.from({ length: 2100 }, (_, index) => bulkRow(`bulk-${index + 50}`, 200_000 + index, base + 20_000 + index)));
	const compactStarted = performance.now();
	assert.equal(await archive.flush(), true);
	const compactMs = performance.now() - compactStarted;
	const compacted = await readFile(path, 'utf8');
	assert.equal(compacted.trim().split('\n').length, 4000, 'a large pending batch compacts back to one line per record');
	assert.equal(Object.keys(archive.records()).length, 4000);
	assert.ok(compactMs < ARCHIVE_BUDGET_MS, `bulk rewrite took ${compactMs.toFixed(1)}ms (budget ${ARCHIVE_BUDGET_MS}ms)`);
	const reloaded = createArchiveStore(logger);
	await reloaded.load();
	assert.equal(Object.keys(reloaded.records()).length, 4000);
	assert.equal(reloaded.records()['bulk-50'].total, 200_000);
	assert.equal(reloaded.records()['bulk-4049'].total, 99_999);
});

test('1200 projection-cache files backfill under budget and the steady sweep performs zero file reads', async (t) => {
	const home = await temporaryHome(t);
	const cache = join(home, 'storages', 'session_projcache', 'sessions');
	await mkdir(cache, { recursive: true });
	const count = 1200;
	for (let offset = 0; offset < count; offset += 100) {
		await Promise.all(Array.from({ length: 100 }, (_, index) => {
			const n = offset + index;
			return writeCache(cache, `cache-${n}`, 10 + n);
		}));
	}
	const archive = createArchiveStore(logger);
	const recovery = createRecovery(logger, archive);
	const firstStarted = performance.now();
	const written = await recovery.sweep();
	const firstMs = performance.now() - firstStarted;
	assert.equal(written, count);
	assert.equal(Object.keys(archive.records()).length, count);
	assert.ok(firstMs < RECOVERY_BUDGET_MS, `1200-file backfill took ${firstMs.toFixed(1)}ms (budget ${RECOVERY_BUDGET_MS}ms)`);
	const markPath = join(home, 'storages', 'usage-quota-recovered.json');
	const markBefore = await readFile(markPath, 'utf8');
	assert.equal(Object.keys(JSON.parse(markBefore).files).length, count);

	const originalReadFile = fs.readFile;
	let cacheReads = 0;
	fs.readFile = async (file, ...rest) => {
		if (String(file).startsWith(cache)) {
			cacheReads += 1;
			throw new Error('steady-state sweep must not read a cache file that was already processed');
		}
		return originalReadFile.call(fs, file, ...rest);
	};
	syncBuiltinESMExports();
	const steadyStarted = performance.now();
	let second;
	try {
		second = await recovery.sweep();
	} finally {
		fs.readFile = originalReadFile;
		syncBuiltinESMExports();
	}
	const steadyMs = performance.now() - steadyStarted;
	assert.equal(second, 0, 'no record is rewritten on a steady-state sweep');
	assert.equal(cacheReads, 0, 'steady state stats each cache file and reads none of them');
	assert.equal(await readFile(markPath, 'utf8'), markBefore, 'an unchanged sweep leaves the watermark untouched');
	assert.ok(steadyMs < RECOVERY_BUDGET_MS, `steady sweep took ${steadyMs.toFixed(1)}ms (budget ${RECOVERY_BUDGET_MS}ms)`);
});

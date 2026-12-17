/**
 * The archive log: append, reload, compaction, torn tail, and the import of the
 * single-document format it replaced.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createArchiveStore } from '../lib/archive.js';

const ctx = { logger: { warn() {}, info() {} } };

/**
 * Point the plugin's storage at a fresh directory, because every path is
 * resolved from `DSH_HOME` at call time.
 * @returns the directory.
 */
async function sandbox() {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-archive-'));
	process.env.DSH_HOME = home;
	return home;
}

/**
 * @param id - session id.
 * @param total - total tokens.
 * @param extra - field overrides.
 * @returns a session row shaped like `sessionRowOf` output.
 */
function session(id, total, extra = {}) {
	return {
		sessionId: id,
		title: `session ${id}`,
		cwd: '/tmp/project',
		createdAt: 1_700_000_000_000,
		updatedAt: 1_700_000_000_000 + total,
		models: [{ key: 'p\u0000m', provider: 'p', model: 'm', uncachedInput: total, output: 0, cacheRead: 0, cacheWrite: 0, total, requests: 1, days: { '2026-11-13': total }, bands: { 130: [total, 0, 0, 0] } }],
		days: [{ day: '2026-11-13', total }],
		total,
		requests: 1,
		...extra,
	};
}

test('a record survives a reload, and the newest version wins', async () => {
	const home = await sandbox();
	const first = createArchiveStore(ctx);
	assert.equal(first.upsert([session('a', 10)]), 'not-ready', 'writing before the log is read must be refused');
	await first.load();
	assert.equal(first.upsert([session('a', 10)]), 'changed');
	assert.equal(first.upsert([session('a', 10)]), 'unchanged');
	await first.flush();
	assert.equal(first.upsert([session('a', 20, { updatedAt: 1_700_000_000_100 })]), 'changed');
	await first.flush();
	const second = createArchiveStore(ctx);
	await second.load();
	assert.equal(second.records().a.total, 20);
	assert.equal(second.records().a.models[0].bands['130'][0], 20);
	assert.ok((await readFile(join(home, 'storages', 'usage-quota-archive.jsonl'), 'utf8')).includes('"total":20'));
});

test('an older read never walks a record backwards', async () => {
	await sandbox();
	const store = createArchiveStore(ctx);
	await store.load();
	store.upsert([session('a', 100, { updatedAt: 1_700_000_000_500 })]);
	await store.flush();
	assert.equal(store.upsert([session('a', 40, { updatedAt: 1_700_000_000_100 })]), 'unchanged');
	assert.equal(store.records().a.total, 100);
});

test('an excluded session is tombstoned and stays gone after a reload', async () => {
	await sandbox();
	const store = createArchiveStore(ctx);
	await store.load();
	store.upsert([session('side', 5)]);
	await store.flush();
	assert.equal(store.upsert([session('side', 5, { title: '侧边 · 临时' })]), 'changed');
	await store.flush();
	assert.equal(store.records().side, undefined);
	const reloaded = createArchiveStore(ctx);
	await reloaded.load();
	assert.equal(reloaded.records().side, undefined);
});

test('a header-marked side session is tombstoned by origin as well', async () => {
	await sandbox();
	const store = createArchiveStore(ctx);
	await store.load();
	assert.equal(store.upsert([session('side-origin', 5)]), 'changed');
	assert.equal(store.records()['side-origin'].total, 5);
	assert.equal(store.upsert([session('side-origin', 5, { origin: 'side' })]), 'changed');
	assert.equal(store.records()['side-origin'], undefined);
});

test('a torn last line is skipped and never merges with the next record', async () => {
	const home = await sandbox();
	const store = createArchiveStore(ctx);
	await store.load();
	store.upsert([session('a', 10)]);
	await store.flush();
	const path = join(home, 'storages', 'usage-quota-archive.jsonl');
	await writeFile(path, '{"id":"torn","total":', { flag: 'a' });
	const reloaded = createArchiveStore(ctx);
	await reloaded.load();
	assert.equal(reloaded.records().a.total, 10);
	assert.equal(reloaded.records().torn, undefined);
	reloaded.upsert([session('b', 30)]);
	await reloaded.flush();
	const again = createArchiveStore(ctx);
	await again.load();
	assert.equal(again.records().b.total, 30, 'the append started on a fresh line');
	assert.equal(again.records().a.total, 10);
});

test('the log compacts once it has grown past its limit', async () => {
	const home = await sandbox();
	const store = createArchiveStore(ctx);
	await store.load();
	const path = join(home, 'storages', 'usage-quota-archive.jsonl');
	for (let index = 1; index <= 140; index += 1) {
		store.upsert([session('a', index, { updatedAt: 1_700_000_000_000 + index })]);
		await store.flush();
	}
	const lines = (await readFile(path, 'utf8')).trim().split('\n').length;
	assert.equal(store.records().a.total, 140);
	assert.ok(lines <= 130, `expected a compacted log, found ${lines} lines`);
	const reloaded = createArchiveStore(ctx);
	await reloaded.load();
	assert.equal(reloaded.records().a.total, 140);
});

test('the legacy single-document file is imported once and retired', async () => {
	const home = await sandbox();
	const legacy = join(home, 'storages', 'usage-quota-archive.json');
	await mkdir(join(home, 'storages'), { recursive: true });
	await writeFile(legacy, `${JSON.stringify({
		version: 1,
		sessions: {
			old: {
				id: 'old',
				title: 'legacy session',
				total: 42,
				requests: 2,
				updatedAt: 1_700_000_000_000,
				models: [{ key: 'p\u0000m', provider: 'p', model: 'm', total: 42, uncachedInput: 42, days: {}, bands: {} }],
				days: [{ day: '2026-11-13', total: 42 }],
			},
		},
	})}\n`, 'utf8');
	const store = createArchiveStore(ctx);
	await store.load();
	assert.equal(store.records().old.total, 42);
	await store.flush();
	const migrated = createArchiveStore(ctx);
	await migrated.load();
	assert.equal(migrated.records().old.total, 42);
	// The legacy file is renamed, so a second read cannot resurrect a deleted record.
	await assert.rejects(readFile(legacy, 'utf8'));
	assert.ok((await readFile(join(home, 'storages', 'usage-quota-archive.json.migrated'), 'utf8')).includes('legacy session'));
});

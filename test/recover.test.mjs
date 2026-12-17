/**
 * Recovery sweep: the projection-cache backfill and its watermark.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createArchiveStore } from '../lib/archive.js';
import { createRecovery } from '../lib/recover.js';
import { PROJECTION_KEY } from '../lib/shared.js';

const ctx = { logger: { warn() {}, info() {} } };

/**
 * Create a temporary DSH home with one projection-cache directory.
 * @returns `{ home, cache }`.
 */
async function sandbox() {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-recover-'));
	const cache = join(home, 'storages', 'session_projcache', 'sessions');
	await mkdir(cache, { recursive: true });
	process.env.DSH_HOME = home;
	return { home, cache };
}

/**
 * Write one projection-cache file the way the host lays it out.
 *
 * The current document is `<root>/session_projcache/sessions/<id>.json` holding
 * `{ version, record: { identity, rows: { key: { ver, seq, val } } } }`; the
 * `identity` block and the version stamp are what a 0.2-line host never wrote.
 * @param cache - cache directory.
 * @param id - session id.
 * @param total - token total.
 * @param options - `{ legacy, ver, inherited }` to write the older document,
 *   another row version, or a fork-inherited prefix.
 */
async function cacheFile(cache, id, total, options = {}) {
	/** The unit's stored state: the `val` of its row. */
	const val = {
		title: `cached ${id}`,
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
				bands: {},
			},
		},
		days: { '2026-11-13': total },
	};
	const rows = { [PROJECTION_KEY]: { ver: options.ver ?? 2, seq: 10, val } };
	const payload = options.legacy === true ? { record: { rows } } : {
		version: 7,
		record: {
			identity: {
				formatVersion: 4,
				createdAt: 1_700_000_000_000,
				cwd: '/tmp/project',
				isSeeded: false,
				inheritedEventCount: options.inherited ?? 0,
			},
			rows,
		},
	};
	await writeFile(join(cache, `${id}.json`), JSON.stringify(payload), 'utf8');
}

test('the first sweep backfills and leaves a watermark', async () => {
	const { home, cache } = await sandbox();
	await cacheFile(cache, 'a', 10);
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 1);
	assert.equal(archive.records().a.total, 10);
	const mark = JSON.parse(await readFile(join(home, 'storages', 'usage-quota-recovered.json'), 'utf8'));
	assert.equal(mark.version, 1);
	assert.equal(typeof mark.files['a.json'].mtimeMs, 'number');
	assert.equal(typeof mark.files['a.json'].size, 'number');
});

test('a document written before the identity field still reads', async () => {
	const { cache } = await sandbox();
	await cacheFile(cache, 'old', 42, { legacy: true });
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 1);
	assert.equal(archive.records().old.total, 42, 'the pre-0.3 document layout is still folded');
});

test('a pre-0.3 fork cache is skipped instead of importing its double-counted total', async () => {
	const { cache } = await sandbox();
	await cacheFile(cache, 'fork', 999, { inherited: 3, ver: 2 });
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 0);
	assert.equal(archive.records().fork, undefined);
});

test('a current fork cache is imported with its own post-fork total', async () => {
	const { cache } = await sandbox();
	await cacheFile(cache, 'fork3', 7, { inherited: 3, ver: 3 });
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 1);
	assert.equal(archive.records().fork3.total, 7);
});

test('a steady-state sweep writes nothing and only reads a changed file', async () => {
	const { home, cache } = await sandbox();
	await cacheFile(cache, 'a', 10);
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	await recovery.sweep();
	const before = await readFile(join(home, 'storages', 'usage-quota-recovered.json'), 'utf8');
	assert.equal(await recovery.sweep(), 0, 'no change, no write');
	assert.equal(await readFile(join(home, 'storages', 'usage-quota-recovered.json'), 'utf8'), before, 'the watermark is untouched');
	await cacheFile(cache, 'b', 20);
	assert.equal(await recovery.sweep(), 1, 'only the new file is folded in');
	assert.equal(archive.records().b.total, 20);
});

test('a cache file that disappears leaves the watermark', async () => {
	const { home, cache } = await sandbox();
	await cacheFile(cache, 'a', 10);
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	await recovery.sweep();
	await rm(join(cache, 'a.json'));
	await recovery.sweep();
	const mark = JSON.parse(await readFile(join(home, 'storages', 'usage-quota-recovered.json'), 'utf8'));
	assert.deepEqual(Object.keys(mark.files), []);
	assert.equal(archive.records().a.total, 10, 'the archived record survives its cache file');
});

test('a corrupt or foreign cache file is skipped, never fatal', async () => {
	const { cache } = await sandbox();
	await writeFile(join(cache, 'broken.json'), '{"record":', 'utf8');
	await writeFile(join(cache, 'foreign.json'), JSON.stringify({ record: { rows: { other: { val: 1 } } } }), 'utf8');
	await writeFile(join(cache, 'empty.json'), '{}', 'utf8');
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 0);
	assert.deepEqual(Object.keys(archive.records()), []);
});

test('a missing cache directory is not an error', async () => {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-recover-empty-'));
	process.env.DSH_HOME = home;
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 0);
});

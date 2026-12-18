/**
 * Recovery sweep: the projection-cache backfill and its watermark.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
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

test('a transient parse failure does not watermark the cache file and is retried after an equal-size repair', async () => {
	const { home, cache } = await sandbox();
	const victim = join(cache, 'victim.json');
	await cacheFile(cache, 'victim', 42);
	const validText = await readFile(victim, 'utf8');
	const fixedTime = new Date(1_700_000_000_000);
	await utimes(victim, fixedTime, fixedTime);
	const validInfo = await stat(victim);
	const invalidText = 'x'.repeat(Buffer.byteLength(validText, 'utf8'));
	assert.equal(Buffer.byteLength(invalidText, 'utf8'), validInfo.size);
	await writeFile(victim, invalidText, 'utf8');
	await utimes(victim, fixedTime, fixedTime);
	const brokenInfo = await stat(victim);
	assert.equal(brokenInfo.mtimeMs, validInfo.mtimeMs);

	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	assert.equal(await recovery.sweep(), 0, 'the unreadable file contributes no record on this pass');
	const markPath = join(home, 'storages', 'usage-quota-recovered.json');
	let earlyMark = null;
	try {
		earlyMark = JSON.parse(await readFile(markPath, 'utf8'));
	} catch {
		earlyMark = null;
	}
	assert.equal(earlyMark?.files?.['victim.json'], undefined, 'a failed parse must not enter the watermark');
	assert.equal(archive.records().victim, undefined);

	await writeFile(victim, validText, 'utf8');
	await utimes(victim, fixedTime, fixedTime);
	const repairedInfo = await stat(victim);
	assert.equal(repairedInfo.size, brokenInfo.size, 'the repair keeps the same size');
	assert.equal(repairedInfo.mtimeMs, brokenInfo.mtimeMs, 'the repair keeps the same mtime');
	assert.equal(await recovery.sweep(), 1, 'the retried file is read and backfilled without dropping the watermark');
	assert.equal(archive.records().victim.total, 42);
	const mark = JSON.parse(await readFile(markPath, 'utf8'));
	assert.equal(mark.files['victim.json'].size, repairedInfo.size);
});

test('a failed archive flush leaves the watermark unwritten and is retried on the next sweep', async () => {
	const { home, cache } = await sandbox();
	await cacheFile(cache, 'retry', 42);
	const archivePath = join(home, 'storages', 'usage-quota-archive.jsonl');
	const markPath = join(home, 'storages', 'usage-quota-recovered.json');
	const archive = createArchiveStore(ctx);
	const recovery = createRecovery(ctx, archive);
	const originalOpen = fs.open;
	let injected = 0;
	fs.open = async (file, ...rest) => {
		if (String(file) === archivePath && injected === 0) {
			injected += 1;
			const error = new Error('injected EIO');
			error.code = 'EIO';
			throw error;
		}
		return originalOpen.call(fs, file, ...rest);
	};
	syncBuiltinESMExports();
	let first;
	try {
		first = await recovery.sweep();
	} finally {
		fs.open = originalOpen;
		syncBuiltinESMExports();
	}
	assert.equal(injected, 1);
	assert.equal(first, 1, 'the row was accepted into the in-memory archive');
	assert.equal(archive.records().retry.total, 42);
	await assert.rejects(readFile(markPath, 'utf8'), 'the watermark must not advance while the archive flush failed');

	const second = await recovery.sweep();
	assert.equal(second, 0, 'the retry flushes pending rows without reading the marked cache file again');
	const mark = JSON.parse(await readFile(markPath, 'utf8'));
	assert.equal(mark.files['retry.json'].size > 0, true);
	const reloaded = createArchiveStore(ctx);
	await reloaded.load();
	assert.equal(reloaded.records().retry.total, 42, 'the retried flush persisted the row before the watermark advanced');
});

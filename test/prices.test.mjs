/**
 * The price document: what the host accepts, normalizes and serves.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createPricesStore, emptyDocument, normalizeDocument } from '../lib/prices.js';
import { DEFAULT_CURRENCY, PRICES_UNIT, PRICES_VERSION } from '../lib/shared.js';

const ctx = { logger: { warn() {}, info() {} } };

/**
 * @param models - model map.
 * @param extra - extra document fields.
 * @returns a submission body.
 */
function body(models, extra = {}) {
	return { version: PRICES_VERSION, models, ...extra };
}

const entry = {
	default: { input: 1, output: 2, cacheRead: 0.5 },
	periods: [{ id: 'peak', label: 'peak', days: [1, 2, 3], allDay: false, start: '09:00', end: '18:00', input: 3, output: 6, cacheRead: 1 }],
};

test('a document round-trips and keeps its currency', () => {
	const result = normalizeDocument(body({ 'p\u0000m': entry }, { currency: 'USD' }));
	assert.equal(result.ok, true);
	assert.equal(result.doc.currency, 'USD');
	assert.equal(result.doc.unit, PRICES_UNIT);
	assert.equal(result.doc.models['p\u0000m'].default.input, 0, 'the legacy default field is normalized to zero');
	assert.equal(result.doc.models['p\u0000m'].periods[0].start, '09:00');
});

test('an absent or unsupported currency falls back to the default', () => {
	assert.equal(normalizeDocument(body({})).doc.currency, DEFAULT_CURRENCY);
	assert.equal(normalizeDocument(body({}, { currency: 'EUR' })).doc.currency, DEFAULT_CURRENCY);
	assert.equal(normalizeDocument(body({}, { currency: 'usd' })).doc.currency, 'USD');
});

test('overlapping periods are refused with the pair of indexes', () => {
	const result = normalizeDocument(body({
		'p\u0000m': {
			periods: [
				{ id: 'a', days: [], allDay: false, start: '09:00', end: '18:00', input: 1 },
				{ id: 'b', days: [], allDay: false, start: '17:00', end: '20:00', input: 1 },
			],
		},
	}));
	assert.equal(result.ok, false);
	assert.equal(result.error, 'overlap');
	assert.deepEqual(result.detail.periods, [0, 1]);
});

test('a bad clock, a bad rate and a bad day list are refused separately', () => {
	assert.equal(normalizeDocument(body({ k: { periods: [{ start: '9', end: '18:00' }] } })).error, 'invalid-start');
	assert.equal(normalizeDocument(body({ k: { periods: [{ start: '09:00', end: '09:00' }] } })).error, 'empty-window');
	assert.equal(normalizeDocument(body({ k: { default: { input: -1 } } })).error, 'invalid-rates');
	assert.equal(normalizeDocument(body({ k: { periods: [{ days: [7] }] } })).error, 'invalid-days');
	assert.equal(normalizeDocument({ models: [] }).ok, true, 'an empty/absent map is legal');
	assert.equal(normalizeDocument(null).error, 'invalid-document');
});

test('rates are clamped to six decimals and empty inputs become zero', () => {
	const result = normalizeDocument(body({
		k: {
			default: { input: 9, output: 9, cacheRead: 9 },
			periods: [{ id: 'all', label: 'all', days: [], allDay: true, start: '00:00', end: '24:00', input: '1.23456789', output: '', cacheRead: null }],
		},
	}));
	assert.equal(result.ok, true);
	assert.equal(result.doc.models.k.periods[0].input, 1.234568);
	assert.equal(result.doc.models.k.periods[0].output, 0);
	assert.equal(result.doc.models.k.periods[0].cacheRead, 0);
	assert.deepEqual(result.doc.models.k.default, { input: 0, output: 0, cacheRead: 0 });
});

test('an empty document matches the served default', () => {
	assert.deepEqual(emptyDocument(), {
		version: PRICES_VERSION,
		currency: DEFAULT_CURRENCY,
		unit: PRICES_UNIT,
		models: {},
	});
});

test('a legacy non-zero default is accepted but normalized to zero, while invalid numbers still fail', () => {
	const result = normalizeDocument(body({
		'p\u0000m': { default: { input: 9, output: 8, cacheRead: 7 }, periods: [] },
	}));
	assert.equal(result.ok, true);
	assert.deepEqual(result.doc.models['p\u0000m'].default, { input: 0, output: 0, cacheRead: 0 });
	assert.equal(normalizeDocument(body({ k: { default: { input: -1 } } })).error, 'invalid-rates');
	const withPeriods = normalizeDocument(body({ 'p\u0000m': entry }));
	assert.equal(withPeriods.ok, true);
	assert.deepEqual(withPeriods.doc.models['p\u0000m'].default, { input: 0, output: 0, cacheRead: 0 });
	assert.equal(withPeriods.doc.models['p\u0000m'].periods[0].input, 3, 'period rates are preserved');
});

/**
 * Point DSH_HOME at a fresh directory for one test.
 * @param t - test context.
 * @returns `{ home, storages, path }`.
 */
async function temporaryPricesHome(t) {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-prices-'));
	const previous = process.env.DSH_HOME;
	process.env.DSH_HOME = home;
	t.after(async () => {
		if (previous === undefined) delete process.env.DSH_HOME;
		else process.env.DSH_HOME = previous;
		await rm(home, { recursive: true, force: true });
	});
	const storages = join(home, 'storages');
	await mkdir(storages, { recursive: true });
	return { home, storages, path: join(storages, 'usage-quota-prices.json') };
}

test('a missing price file is a legal empty document while a valid file round-trips', async (t) => {
	const { path } = await temporaryPricesHome(t);
	const store = createPricesStore(ctx);
	const absent = await store.load();
	assert.deepEqual(absent, { ok: true, doc: emptyDocument() });
	const saved = await store.save(body({ 'p\u0000m': { default: { input: 0, output: 0, cacheRead: 0 }, periods: [] } }));
	assert.equal(saved.ok, true);
	const text = await readFile(path, 'utf8');
	const reread = await createPricesStore(ctx).load();
	assert.equal(reread.ok, true);
	assert.deepEqual(reread.doc, JSON.parse(text));
});

test('corrupt or schema-rejected price files report prices-unreadable and saves refuse to overwrite them', async (t) => {
	const { path } = await temporaryPricesHome(t);
	const original = '{"version":2,"models":{"broken":';
	await writeFile(path, original, 'utf8');
	const store = createPricesStore(ctx);
	assert.deepEqual(await store.load(), { ok: false, error: 'prices-unreadable' });
	const refused = await store.save(body({ 'p\u0000m': entry }));
	assert.deepEqual(refused, { ok: false, error: 'prices-unreadable' });
	assert.equal(await readFile(path, 'utf8'), original, 'the damaged bytes are untouched');

	const rejected = '{"version":2,"models":{"bad":{"default":{"input":-5}}}}';
	await writeFile(path, rejected, 'utf8');
	assert.deepEqual(await store.load(), { ok: false, error: 'prices-unreadable' });
	const refusedAgain = await store.save(body({ 'p\u0000m': entry }));
	assert.deepEqual(refusedAgain, { ok: false, error: 'prices-unreadable' });
	assert.equal(await readFile(path, 'utf8'), rejected);
});

test('a non-ENOENT price read failure is not a legal empty table and cannot be overwritten', async (t) => {
	const { path } = await temporaryPricesHome(t);
	const original = `${JSON.stringify({
		version: PRICES_VERSION,
		currency: 'CNY',
		unit: PRICES_UNIT,
		models: { 'p\u0000m': { default: { input: 0, output: 0, cacheRead: 0 }, periods: [] } },
	}, null, 2)}\n`;
	await writeFile(path, original, 'utf8');
	const originalReadFile = fs.readFile;
	let injected = 0;
	fs.readFile = async (file, ...rest) => {
		if (String(file) === path) {
			injected += 1;
			const error = new Error('injected EIO');
			error.code = 'EIO';
			throw error;
		}
		return originalReadFile.call(fs, file, ...rest);
	};
	syncBuiltinESMExports();
	const store = createPricesStore(ctx);
	let loaded;
	let refused;
	try {
		loaded = await store.load();
		refused = await store.save(body({ 'p\u0000m': entry }));
	} finally {
		fs.readFile = originalReadFile;
		syncBuiltinESMExports();
	}
	assert.ok(injected >= 2, 'the failed load and the save readiness check both saw the unreadable file');
	assert.deepEqual(loaded, { ok: false, error: 'prices-unreadable' });
	assert.deepEqual(refused, { ok: false, error: 'prices-unreadable' });
	assert.equal(await readFile(path, 'utf8'), original, 'the unreadable original is preserved');
	const recovered = await store.load();
	assert.equal(recovered.ok, true, 'a later readable load succeeds without a stale failure cache');
	assert.equal(recovered.doc.models['p\u0000m'].default.input, 0);
});

test('a price save repairs only after a successful read, never from a corrupt on-disk state', async (t) => {
	const { path } = await temporaryPricesHome(t);
	const valid = body({ 'p\u0000m': entry });
	await writeFile(path, '{"models":', 'utf8');
	const store = createPricesStore(ctx);
	assert.deepEqual(await store.load(), { ok: false, error: 'prices-unreadable' });
	await writeFile(path, `${JSON.stringify({ version: PRICES_VERSION, currency: 'CNY', unit: PRICES_UNIT, models: {} })}\n`, 'utf8');
	const result = await store.save(valid);
	assert.equal(result.ok, true, 'the user can save after fixing the file externally');
	const saved = JSON.parse(await readFile(path, 'utf8'));
	assert.equal(saved.models['p\u0000m'].default.input, 0);
	assert.equal(saved.models['p\u0000m'].periods.length, 1);
});

test('concurrent saves are serialized per price path with unique temp names and an atomic rename', async (t) => {
	const { storages, path } = await temporaryPricesHome(t);
	const first = createPricesStore(ctx);
	const second = createPricesStore(ctx);
	const submissions = Array.from({ length: 20 }, (_, index) => body({
		'p\u0000m': {
			default: { input: 0, output: 0, cacheRead: 0 },
			periods: [{ id: 'all', label: `save ${index + 1}`, days: [], allDay: true, start: '00:00', end: '24:00', input: index + 1, output: index + 2, cacheRead: 0 }],
		},
	}, { currency: index % 2 === 0 ? 'CNY' : 'USD' }));
	const results = await Promise.all(submissions.map((doc, index) => (index % 2 === 0 ? first : second).save(doc)));
	assert.equal(results.length, 20);
	for (const result of results) assert.equal(result.ok, true, 'no concurrent save may fail with ENOENT');
	const finalDoc = JSON.parse(await readFile(path, 'utf8'));
	assert.equal(finalDoc.models['p\u0000m'].periods[0].label, 'save 20', 'the last submitted save wins in call order');
	assert.equal(finalDoc.models['p\u0000m'].periods[0].input, 20);
	assert.deepEqual(finalDoc.models['p\u0000m'].default, { input: 0, output: 0, cacheRead: 0 });
	assert.equal(finalDoc.currency, 'USD');
	const leftovers = (await readdir(storages)).filter(name => name.includes('.tmp'));
	assert.deepEqual(leftovers, [], 'temporary files are renamed or cleaned up');
});

test('a failed price save cleans up its unique temp file and preserves the previous valid document', async (t) => {
	const { storages, path } = await temporaryPricesHome(t);
	const store = createPricesStore(ctx);
	const initial = await store.save(body({ 'p\u0000m': { default: { input: 1, output: 1, cacheRead: 0 }, periods: [] } }));
	assert.equal(initial.ok, true);
	const before = await readFile(path, 'utf8');
	const originalWriteFile = fs.writeFile;
	let injected = 0;
	fs.writeFile = async (file, ...rest) => {
		if (String(file).includes('usage-quota-prices.json.') && injected === 0) {
			injected += 1;
			const error = new Error('injected ENOSPC');
			error.code = 'ENOSPC';
			throw error;
		}
		return originalWriteFile.call(fs, file, ...rest);
	};
	syncBuiltinESMExports();
	let failed = null;
	try {
		await store.save(body({ 'p\u0000m': { default: { input: 9, output: 9, cacheRead: 0 }, periods: [] } }));
	} catch (error) {
		failed = error;
	} finally {
		fs.writeFile = originalWriteFile;
		syncBuiltinESMExports();
	}
	assert.equal(injected, 1);
	assert.ok(failed !== null);
	assert.equal(await readFile(path, 'utf8'), before, 'the previous valid document is untouched after a failed temp write');
	const leftovers = (await readdir(storages)).filter(name => name.includes('.tmp'));
	assert.deepEqual(leftovers, []);
});

/**
 * Client store behaviour against a mocked HTTP host: price-document reads,
 * unreadable-file failure states, save guards and in-flight de-duplication.
 * These execute the real `client/src/stores.js` module the bundle inlines.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

let modules = 0;

/** A fresh copy of the stores module so each case starts from idle state. */
async function freshStores() {
	modules += 1;
	return import(new URL(`../client/src/stores.js?case=${modules}`, import.meta.url).href);
}

/** Plain price document with one priced model. */
function docWithDefault(value = 2) {
	return {
		version: 2,
		currency: 'CNY',
		unit: 'per-1M-tokens',
		models: {
			'prov\u0000M': {
				default: { input: 0, output: 0, cacheRead: 0 },
				periods: [{ id: 'p1', label: 'all', days: [], allDay: true, start: '', end: '', input: value, output: 0, cacheRead: 0 }],
			},
		},
	};
}

/** Response stub shaped like the subset of fetch Response requestJson reads. */
function reply(ok, body, status = ok ? 200 : 422) {
	return { ok, status, json: async () => body };
}

function deferred() {
	let resolve;
	let reject;
	const promise = new Promise((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

/** Run one case with a stubbed global fetch, restoring it afterwards. */
async function withFetch(handler, run) {
	const original = globalThis.fetch;
	const calls = [];
	globalThis.fetch = async (url, init = {}) => {
		calls.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {}, body: init.body });
		return handler(url, init);
	};
	try {
		await run(calls);
	} finally {
		globalThis.fetch = original;
	}
}

async function until(predicate) {
	for (let tick = 0; tick < 200; tick += 1) {
		if (predicate()) return;
		await new Promise(resolve => setTimeout(resolve, 0));
	}
	throw new Error('condition was not reached');
}

test('loadPrices marks loaded only on HTTP 2xx + ok:true + doc object; ENOENT empty doc is valid', async () => {
	const stores = await freshStores();
	const emptyDoc = { version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: {} };
	await withFetch(() => reply(true, { ok: true, doc: emptyDoc, file: '/isolated/prices.json' }), async calls => {
		assert.equal(await stores.loadPrices(), true);
		const record = stores.pricesRecord();
		assert.equal(record.loaded, true);
		assert.equal(record.status, 'ready');
		assert.equal(record.error, null);
		assert.equal(record.errorCode, null);
		assert.equal(record.file, '/isolated/prices.json');
		assert.deepEqual(record.doc, emptyDoc);
		assert.equal(stores.pricesSnapshot(), record.doc);
		assert.equal(calls.length, 1);
		assert.equal(calls[0].url, '/api/usage-quota/prices');
		assert.equal(calls[0].method, 'GET');
	});
	// canSavePrices is the page's single guard: loaded + not saving + dirty.
	assert.equal(stores.pricesRecord().loaded, true);
});

test('D11-#5: GET 422 prices-unreadable leaves loaded:false, exposes a localized error and never fabricates a table', async () => {
	const stores = await freshStores();
	let state = 'broken';
	const calls = [];
	const original = globalThis.fetch;
	globalThis.fetch = async (url, init = {}) => {
		calls.push({ url: String(url), method: init.method || 'GET' });
		if (state === 'broken') return reply(false, { ok: false, error: 'prices-unreadable' }, 422);
		return reply(true, { ok: true, doc: docWithDefault(3), file: '/isolated/prices.json' });
	};
	try {
		assert.equal(await stores.loadPrices(), false);
		let record = stores.pricesRecord();
		assert.equal(record.loaded, false);
		assert.equal(record.status, 'error');
		assert.equal(record.error, 'error.pricesUnreadable');
		assert.equal(record.errorCode, 'prices-unreadable');
		assert.equal(record.doc, null, 'a failed read must not look like a valid empty price document');
		assert.equal(record.file, null);
		// The next write would overwrite the original file, so the page blocks it.
		const { canSavePrices } = await import('../client/src/pricing-core.js');
		assert.equal(canSavePrices(record, true), false);

		// Once the file is readable again the error clears and saving is allowed.
		state = 'fixed';
		assert.equal(await stores.loadPrices(), true);
		record = stores.pricesRecord();
		assert.equal(record.loaded, true);
		assert.equal(record.status, 'ready');
		assert.equal(record.error, null);
		assert.equal(record.errorCode, null);
		assert.equal(record.doc, stores.pricesSnapshot());
		assert.equal(stores.pricesSnapshot().models['prov\u0000M'].periods[0].input, 3);
		assert.equal(canSavePrices(record, true), true);
		assert.equal(calls.length, 2);
	} finally {
		globalThis.fetch = original;
	}
});

test('D11-#5: non-2xx, a 200 with ok:false, and network failures all keep loaded:false', async () => {
	const { canSavePrices } = await import('../client/src/pricing-core.js');
	// HTTP 200 carrying ok:false is still a failure; contract-wise only ok:true loads.
	{
		const stores = await freshStores();
		await withFetch(() => reply(true, { ok: false, error: 'prices-unreadable' }, 200), async () => {
			assert.equal(await stores.loadPrices(), false);
			const record = stores.pricesRecord();
			assert.equal(record.loaded, false);
			assert.equal(record.status, 'error');
			assert.equal(record.error, 'error.pricesUnreadable');
			assert.equal(record.errorCode, 'prices-unreadable');
			assert.equal(canSavePrices(record, true), false);
		});
	}
	// A non-2xx generic failure maps to the generic read-failure copy.
	{
		const stores = await freshStores();
		await withFetch(() => reply(false, { ok: false, error: 'internal' }, 500), async () => {
			assert.equal(await stores.loadPrices(), false);
			const record = stores.pricesRecord();
			assert.equal(record.loaded, false);
			assert.equal(record.error, 'error.prices');
			assert.equal(record.errorCode, 'internal');
			assert.equal(canSavePrices(record, true), false);
		});
	}
	// A network rejection is a read failure with no fabricated document.
	{
		const stores = await freshStores();
		await withFetch(() => Promise.reject(new Error('offline')), async () => {
			assert.equal(await stores.loadPrices(), false);
			const record = stores.pricesRecord();
			assert.equal(record.loaded, false);
			assert.equal(record.status, 'error');
			assert.equal(record.error, 'error.prices');
			assert.equal(record.errorCode, null);
			assert.equal(record.doc, null);
			assert.equal(canSavePrices(record, true), false);
		});
	}
});

test('a failed reload after an earlier success disables saving and keeps the last good document visible', async () => {
	const { canSavePrices } = await import('../client/src/pricing-core.js');
	const stores = await freshStores();
	let state = 'ok';
	await withFetch(() => (state === 'ok'
		? reply(true, { ok: true, doc: docWithDefault(5), file: '/isolated/prices.json' })
		: reply(false, { ok: false, error: 'prices-unreadable' }, 422)), async () => {
		assert.equal(await stores.loadPrices(), true);
		const good = stores.pricesSnapshot();
		assert.equal(stores.pricesRecord().loaded, true);
		state = 'broken';
		assert.equal(await stores.loadPrices(), false);
		const record = stores.pricesRecord();
		assert.equal(record.loaded, false);
		assert.equal(record.status, 'error');
		assert.equal(record.error, 'error.pricesUnreadable');
		assert.equal(record.errorCode, 'prices-unreadable');
		assert.equal(record.doc, good, 'the last readable document is kept, never replaced by an empty table');
		assert.equal(record.file, '/isolated/prices.json');
		assert.equal(canSavePrices(record, true), false);
	});
});

test('savePrices sends one PUT with the host contract headers, applies the returned doc and refreshes state', async () => {
	const stores = await freshStores();
	const payload = { version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: { 'prov\u0000M': { default: { input: 0, output: 0, cacheRead: 0 }, periods: [] } } };
	const normalized = docWithDefault(4);
	await withFetch(() => reply(true, { ok: true, doc: normalized }), async calls => {
		const result = await stores.savePrices(payload);
		assert.deepEqual(result, { ok: true });
		assert.equal(calls.length, 1);
		assert.equal(calls[0].url, '/api/usage-quota/prices');
		assert.equal(calls[0].method, 'PUT');
		assert.equal(calls[0].headers['content-type'], 'application/json');
		assert.equal(calls[0].headers['x-usage-quota-action'], 'save');
		assert.deepEqual(JSON.parse(calls[0].body), payload);
		const record = stores.pricesRecord();
		assert.equal(record.status, 'ready');
		assert.equal(record.loaded, true);
		assert.equal(record.error, null);
		assert.equal(record.errorCode, null);
		assert.deepEqual(record.doc, normalized, 'state refreshes from the normalized document the host returned');
	});
});

test('D10-#3: concurrent savePrices calls join one in-flight PUT; saving disables the button and later saves work', async () => {
	const { canSavePrices } = await import('../client/src/pricing-core.js');
	const stores = await freshStores();
	const first = deferred();
	const second = deferred();
	const responses = [first, second];
	const normalizedA = docWithDefault(6);
	const normalizedC = docWithDefault(8);
	let puts = 0;
	await withFetch(() => {
		const slot = responses[puts];
		puts += 1;
		return slot.promise;
	}, async calls => {
		const payloadA = { version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: { A: { periods: [] } } };
		const payloadB = { version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: { B: { periods: [] } } };
		const payloadC = { version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: { C: { periods: [] } } };
		const p1 = stores.savePrices(payloadA);
		// The saving state is synchronous, so the button is already disabled and the
		// page's save handler returns before reading a second draft.
		const savingRecord = stores.pricesRecord();
		assert.equal(savingRecord.status, 'saving');
		assert.equal(canSavePrices(savingRecord, true), false);
		const p2 = stores.savePrices(payloadB);
		assert.equal(p2, p1, 'a second call while saving shares the first promise');
		assert.equal(puts, 1, 'only one PUT is dispatched while saving');

		first.resolve(reply(true, { ok: true, doc: normalizedA }));
		assert.deepEqual(await p1, { ok: true });
		assert.deepEqual(await p2, { ok: true });
		assert.equal(puts, 1);
		let record = stores.pricesRecord();
		assert.equal(record.status, 'ready');
		assert.equal(record.loaded, true);
		assert.equal(record.error, null);
		assert.deepEqual(record.doc, normalizedA);
		assert.equal(canSavePrices(record, true), true, 'after the save settles the button is usable again');
		assert.deepEqual(JSON.parse(calls[0].body), payloadA, 'the joined call did not replace the in-flight body');

		// A later edit can save again.
		const p3 = stores.savePrices(payloadC);
		assert.equal(puts, 2);
		assert.equal(calls[1].method, 'PUT');
		second.resolve(reply(true, { ok: true, doc: normalizedC }));
		assert.deepEqual(await p3, { ok: true });
		record = stores.pricesRecord();
		assert.deepEqual(record.doc, normalizedC);
		assert.equal(canSavePrices(record, true), true);
	});
});

test('D10-#3: a failed save clears the in-flight slot, allows retry and maps prices-unreadable to disabled saving', async () => {
	const { canSavePrices } = await import('../client/src/pricing-core.js');
	const stores = await freshStores();
	const payload = { version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: {} };
	let mode = 'loaded';
	let puts = 0;
	await withFetch((url, init) => {
		if ((init.method || 'GET') === 'GET') return reply(true, { ok: true, doc: docWithDefault(2), file: '/isolated/prices.json' });
		puts += 1;
		if (mode === 'invalid') return reply(false, { ok: false, error: 'invalid-rates', detail: 'bad field' }, 422);
		if (mode === 'unreadable') return reply(false, { ok: false, error: 'prices-unreadable' }, 422);
		return reply(true, { ok: true, doc: docWithDefault(7) });
	}, async () => {
		assert.equal(await stores.loadPrices(), true);
		assert.equal(canSavePrices(stores.pricesRecord(), true), true);

		// Validation failure: the PUT settles with an error, the loaded doc stays
		// and the user may retry.
		mode = 'invalid';
		const failed = await stores.savePrices(payload);
		assert.deepEqual(failed, { ok: false, error: 'invalid-rates', detail: 'bad field' });
		let record = stores.pricesRecord();
		assert.equal(record.status, 'error');
		assert.equal(record.error, 'error.save');
		assert.equal(record.errorCode, 'invalid-rates');
		assert.equal(record.loaded, true);
		assert.equal(canSavePrices(record, true), true, 'a failed validation save can be retried');
		assert.equal(puts, 1);

		// Retry succeeds: a second PUT is really sent once the first settled.
		mode = 'ok';
		assert.deepEqual(await stores.savePrices(payload), { ok: true });
		assert.equal(puts, 2);
		record = stores.pricesRecord();
		assert.equal(record.status, 'ready');
		assert.equal(record.loaded, true);
		assert.equal(record.doc.models['prov\u0000M'].periods[0].input, 7);

		// The host reports the on-disk document unreadable at save time: saving is
		// disabled until a successful read, never silently reported as saved.
		mode = 'unreadable';
		const blocked = await stores.savePrices(payload);
		assert.deepEqual(blocked, { ok: false, error: 'prices-unreadable', detail: null });
		assert.equal(puts, 3);
		record = stores.pricesRecord();
		assert.equal(record.loaded, false);
		assert.equal(record.status, 'error');
		assert.equal(record.error, 'error.pricesUnreadable');
		assert.equal(record.errorCode, 'prices-unreadable');
		assert.equal(canSavePrices(record, true), false);
	});
});

test('a save success without a returned doc refreshes from a follow-up GET', async () => {
	const stores = await freshStores();
	const refreshed = docWithDefault(9);
	await withFetch((url, init) => {
		if ((init.method || 'GET') === 'PUT') return reply(true, { ok: true });
		return reply(true, { ok: true, doc: refreshed, file: '/isolated/prices.json' });
	}, async calls => {
		const result = await stores.savePrices({ version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: {} });
		assert.deepEqual(result, { ok: true });
		assert.deepEqual(calls.map(call => call.method), ['PUT', 'GET']);
		const record = stores.pricesRecord();
		assert.equal(record.loaded, true);
		assert.equal(record.status, 'ready');
		assert.deepEqual(record.doc, refreshed);
	});
});

test('bootstrapPrices paints a cached draft but a failed read keeps loaded:false and never caches the failure', async () => {
	const { canSavePrices } = await import('../client/src/pricing-core.js');
	const cached = docWithDefault(11);
	const items = new Map([['dsh-usage-quota:prices:v2', JSON.stringify(cached)]]);
	const writes = [];
	const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
	Object.defineProperty(globalThis, 'localStorage', {
		value: {
			getItem: key => (items.has(key) ? items.get(key) : null),
			setItem: (key, value) => {
				items.set(key, value);
				writes.push({ key, value });
			},
			removeItem: key => items.delete(key),
		},
		configurable: true,
	});
	try {
		const stores = await freshStores();
		await withFetch(() => reply(false, { ok: false, error: 'prices-unreadable' }, 422), async () => {
			stores.bootstrapPrices();
			await until(() => stores.pricesRecord().status === 'error');
			const record = stores.pricesRecord();
			assert.equal(record.loaded, false);
			assert.equal(record.error, 'error.pricesUnreadable');
			assert.equal(record.errorCode, 'prices-unreadable');
			assert.deepEqual(record.doc, cached, 'the cached document is only a paint hint, not a readable file');
			assert.equal(canSavePrices(record, true), false);
			assert.equal(writes.length, 0, 'a failed read must not overwrite the cache with an empty table');
		});
	} finally {
		if (originalStorage === undefined) delete globalThis.localStorage;
		else Object.defineProperty(globalThis, 'localStorage', originalStorage);
	}
});

test('D1-#1: trackerSet ignores unchanged values and no longer stores or compares requests', async () => {
	const stores = await freshStores();
	let notified = 0;
	const unsubscribe = stores.trackerSubscribe(() => {
		notified += 1;
	});
	const base = {
		hasModel: true,
		sessionId: 'session-1',
		provider: 'prov',
		model: 'M',
		total: 10,
		buckets: { uncachedInput: 10, output: 0, cacheRead: 0 },
		bands: null,
		bandCount: 0,
		title: 'title',
	};
	stores.trackerSet(base);
	assert.equal(notified, 1);
	assert.equal('requests' in stores.trackerSnapshot(), false, 'the unused requests field is gone from the tracker store');
	// A publish that differs only by the removed field is a no-op.
	stores.trackerSet({ ...base, requests: 5 });
	assert.equal(notified, 1);
	// A real change still notifies subscribers.
	stores.trackerSet({ ...base, total: 11 });
	assert.equal(notified, 2);
	assert.equal(stores.trackerSnapshot().total, 11);
	unsubscribe();
	stores.trackerSet({ ...base, total: 12 });
	assert.equal(notified, 2, 'unsubscribed listeners stop receiving updates');
});

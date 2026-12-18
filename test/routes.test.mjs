/**
 * The plugin as the host sees it: `apply()` wires three routes, the projection,
 * the archive capture and the recovery sweep, and each route answers over HTTP.
 *
 * This runs the real `index.js` — the only stub is the host context — so a
 * missing import, a renamed service or a broken handler shows up here instead
 * of in the running app.
 */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { apply, inject } from '../index.js';
import { PROJECTION_KEY } from '../lib/shared.js';

/**
 * One `usageQuotaByModel` view value.
 * @param total - token total.
 * @param title - session title.
 * @returns the view.
 */
function usageView(total, title = 'a session') {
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
 * One fake request.
 * @param options - method, url, headers, body chunks.
 * @returns the request stub.
 */
function request(options = {}) {
	const chunks = options.body === undefined ? [] : [Buffer.from(JSON.stringify(options.body), 'utf8')];
	return {
		method: options.method ?? 'GET',
		url: options.url ?? '/api/usage-quota/snapshot',
		headers: options.headers ?? { host: '127.0.0.1:55255' },
		socket: { remoteAddress: options.remoteAddress ?? '127.0.0.1' },
		async *[Symbol.asyncIterator]() {
			for (const chunk of chunks) yield chunk;
		},
	};
}

/** @returns a response stub that records status and parsed body. */
function response() {
	return {
		status: 0,
		headers: null,
		raw: '',
		writeHead(status, headers) {
			this.status = status;
			this.headers = headers;
			return this;
		},
		end(body) {
			this.raw = body === undefined ? '' : body;
			return this;
		},
		/** @returns the parsed JSON body. */
		json() {
			return JSON.parse(this.raw);
		},
	};
}

/**
 * Build the host context the plugin expects.
 * @param options - `{ totals }` per-session token totals.
 * @returns `{ ctx, routes, disposers }`.
 */
function host(options = {}) {
	const totals = options.totals ?? { s1: 120, s2: 30 };
	const routes = new Map();
	const registered = [];
	const disposers = [];
	let projectionDefinition = null;
	let eventListener = null;
	const projections = {
		async register(definition) {
			projectionDefinition = definition;
			return { dispose() {} };
		},
		onEventChanged(listener) {
			eventListener = listener;
			return () => {};
		},
		getProjections(subject, keys) {
			assert.deepEqual(keys, [PROJECTION_KEY]);
			return {
				asOfSeq: 1,
				values: { [PROJECTION_KEY]: usageView(totals[subject.id] ?? 0, `session ${subject.id}`) },
			};
		},
	};
	const ctx = {
		logger: { info() {}, warn() {}, error() {} },
		// Declared injections arrive as plain context properties.
		sessionProjections: projections,
		webServer: {
			register(route) {
				registered.push(route);
				routes.set(route.path, route.handler);
				return () => routes.delete(route.path);
			},
		},
		effect(execute, label) {
			const dispose = execute();
			const wrapped = typeof dispose === 'function' ? dispose : () => {};
			disposers.push({ label, dispose: wrapped });
			return wrapped;
		},
		get(name) {
			if (name === 'workspaceRegistry') return { archivedSessionIds: [] };
			if (name === 'sessionProjections') return projections;
			if (name === 'sessionQuery') {
				return {
					async listSessions() {
						return Object.keys(totals).map(id => ({ header: { id, createdAt: 1_700_000_000_000, cwd: null }, live: true }));
					},
					async observeSession(id) {
						return { data: { id }, dispose() {} };
					},
				};
			}
			if (name === 'llm') {
				return {
					listProviders: () => [{ id: 'p', name: 'Provider' }],
					listModels: async () => [{ id: 'm', name: 'Model' }],
					listConfigurableProviders: () => [{ provider: 'p', displayName: 'Provider' }],
				};
			}
			return undefined;
		},
	};
	return {
		ctx,
		routes,
		routeOf: path => registered.find(route => route.path === path),
		projection: () => projectionDefinition,
		emit: (session, changes) => {
			assert.equal(typeof eventListener, 'function', 'the plugin subscribed to the change feed');
			eventListener(session, changes);
		},
		dispose: async () => {
			for (const entry of disposers.reverse()) await entry.dispose();
		},
	};
}

/**
 * Install the plugin against a fresh storage directory.
 * @param options - `{ totals }`.
 * @returns the harness plus its storage directory.
 */
async function boot(options = {}) {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-routes-'));
	process.env.DSH_HOME = home;
	const harness = host(options);
	await apply(harness.ctx);
	return { ...harness, home };
}

test('apply registers the projection plus the routes and effects it needs', async () => {
	const harness = await boot();
	assert.deepEqual(inject, ['sessionProjections', 'webServer']);
	assert.ok(harness.projection() !== null, 'the projection unit was registered');
	assert.deepEqual([...harness.routes.keys()].sort(), [
		'/api/usage-quota/models',
		'/api/usage-quota/prices',
		'/api/usage-quota/snapshot',
	]);
	for (const path of harness.routes.keys()) {
		assert.equal(harness.routeOf(path).auth, 'anonymous', `${path} carries its own admission`);
		assert.equal(harness.routeOf(path).kind, 'exact');
	}
	await harness.dispose();
});

test('the snapshot route answers with the aggregated corpus', async () => {
	const harness = await boot({ totals: { s1: 120, s2: 30 } });
	const handler = harness.routes.get('/api/usage-quota/snapshot');
	const res = response();
	await handler(request({ url: '/api/usage-quota/snapshot?archived=0' }), res);
	assert.equal(res.status, 200);
	const body = res.json();
	assert.equal(body.ok, true);
	assert.equal(body.totals.total, 150);
	assert.equal(body.totals.sessions, 2);
	assert.deepEqual(body.sessions.map(session => session.sessionId).sort(), ['s1', 's2']);
	assert.equal(typeof body.timezone.offsetMinutes, 'number');
	await harness.dispose();
});

test('the snapshot route folds archived sessions back in on demand', async () => {
	const harness = await boot({ totals: { s1: 120 } });
	const handler = harness.routes.get('/api/usage-quota/snapshot');
	const live = response();
	await handler(request({ url: '/api/usage-quota/snapshot?archived=0' }), live);
	assert.equal(live.json().archived, false);
	const all = response();
	await handler(request({ url: '/api/usage-quota/snapshot?archived=1&refresh=1' }), all);
	assert.equal(all.json().archived, true);
	await harness.dispose();
});

test('the prices route round-trips a document, including its currency', async () => {
	const harness = await boot();
	const handler = harness.routes.get('/api/usage-quota/prices');

	const read = response();
	await handler(request({ url: '/api/usage-quota/prices' }), read);
	assert.equal(read.status, 200);
	assert.equal(read.json().ok, true);
	assert.equal(typeof read.json().file, 'string');

	const write = response();
	await handler(request({
		method: 'PUT',
		url: '/api/usage-quota/prices',
		headers: {
			host: '127.0.0.1:55255',
			'content-type': 'application/json',
			'x-usage-quota-action': 'save',
		},
		body: { currency: 'USD', models: { 'p\u0000m': { default: { input: 2, output: 8, cacheRead: 0.5 }, periods: [] } } },
	}), write);
	assert.equal(write.status, 200);
	assert.equal(write.json().doc.currency, 'USD');

	const again = response();
	await handler(request({ url: '/api/usage-quota/prices' }), again);
	assert.equal(again.json().doc.currency, 'USD');
	assert.equal(again.json().doc.models['p\u0000m'].default.output, 0, 'the legacy default field is normalized to zero');
	await harness.dispose();
});

test('an unreadable price file is reported as an error and the route refuses to overwrite it', async () => {
	const harness = await boot();
	const storages = join(harness.home, 'storages');
	await mkdir(storages, { recursive: true });
	const path = join(storages, 'usage-quota-prices.json');
	const damaged = '{"version":2,"models":';
	await writeFile(path, damaged, 'utf8');
	const handler = harness.routes.get('/api/usage-quota/prices');

	const read = response();
	await handler(request({ url: '/api/usage-quota/prices' }), read);
	assert.equal(read.status, 422);
	assert.deepEqual(read.json(), { ok: false, error: 'prices-unreadable' });

	const write = response();
	await handler(request({
		method: 'PUT',
		url: '/api/usage-quota/prices',
		headers: {
			host: '127.0.0.1:55255',
			'content-type': 'application/json',
			'x-usage-quota-action': 'save',
		},
		body: { currency: 'USD', models: {} },
	}), write);
	assert.equal(write.status, 422);
	assert.deepEqual(write.json(), { ok: false, error: 'prices-unreadable' });
	assert.equal(await readFile(path, 'utf8'), damaged, 'a rejected save leaves the damaged file in place');
	await harness.dispose();
});

test('a write without the CSRF pair is refused before it reaches the document', async () => {
	const harness = await boot();
	const handler = harness.routes.get('/api/usage-quota/prices');
	const noHeader = response();
	await handler(request({
		method: 'PUT',
		headers: { host: '127.0.0.1:55255', 'content-type': 'application/json' },
		body: { models: {} },
	}), noHeader);
	assert.equal(noHeader.status, 403);
	const wrongType = response();
	await handler(request({
		method: 'PUT',
		headers: { host: '127.0.0.1:55255', 'content-type': 'text/plain', 'x-usage-quota-action': 'save' },
		body: { models: {} },
	}), wrongType);
	assert.equal(wrongType.status, 415);
	const wrongMethod = response();
	await handler(request({ method: 'POST', url: '/api/usage-quota/prices' }), wrongMethod);
	assert.equal(wrongMethod.status, 405);
	await harness.dispose();
});

test('the models route serves the host catalog', async () => {
	const harness = await boot();
	const handler = harness.routes.get('/api/usage-quota/models');
	const res = response();
	await handler(request({ url: '/api/usage-quota/models' }), res);
	assert.equal(res.status, 200);
	const body = res.json();
	assert.equal(body.ok, true);
	assert.deepEqual(body.models.map(model => model.model), ['m']);
	await harness.dispose();
});

test('a foreign host is refused on every route', async () => {
	const harness = await boot();
	for (const path of harness.routes.keys()) {
		const res = response();
		await harness.routes.get(path)(request({ url: path, headers: { host: 'attacker.example' } }), res);
		assert.equal(res.status, 403, `expected ${path} to refuse a foreign host`);
	}
	await harness.dispose();
});

test('a capture queued behind the log load still reaches the file on shutdown', async () => {
	const harness = await boot({ totals: {} });
	// Fired before the archive finished reading: the record must be queued, not
	// dropped, and the async disposer is what has to land it.
	harness.emit(
		{ id: 's9', header: { id: 's9', createdAt: 1_700_000_000_000, cwd: '/tmp/project' } },
		[{ key: PROJECTION_KEY, val: usageView(50, 'late session') }],
	);
	await harness.dispose();
	const log = await readFile(join(harness.home, 'storages', 'usage-quota-archive.jsonl'), 'utf8');
	assert.ok(log.includes('"id":"s9"'), `expected the captured record in the log, saw ${log}`);
	assert.ok(log.includes('"total":50'));
});

test('a change outside this projection is ignored', async () => {
	const harness = await boot({ totals: {} });
	harness.emit({ id: 's9', header: { id: 's9', createdAt: 1 } }, [{ key: 'someOtherUnit', val: { anything: true } }]);
	await harness.dispose();
	const log = await readFile(join(harness.home, 'storages', 'usage-quota-archive.jsonl'), 'utf8').catch(() => '');
	assert.equal(log.includes('s9'), false);
});

test('the first snapshot route includes the rows recovered by the initial sweep', async (t) => {
	const home = await mkdtemp(join(tmpdir(), 'usage-quota-routes-recover-'));
	const previous = process.env.DSH_HOME;
	process.env.DSH_HOME = home;
	t.after(async () => {
		if (previous === undefined) delete process.env.DSH_HOME;
		else process.env.DSH_HOME = previous;
		await rm(home, { recursive: true, force: true });
	});
	const cache = join(home, 'storages', 'session_projcache', 'sessions');
	await mkdir(cache, { recursive: true });
	const total = 60;
	await Promise.all(Array.from({ length: total }, (_, index) => {
		const id = `cached-${index}`;
		const payload = {
			version: 7,
			record: {
				identity: { formatVersion: 4, createdAt: 1_700_000_000_000, cwd: '/tmp/project', isSeeded: false, inheritedEventCount: 0 },
				rows: { [PROJECTION_KEY]: { ver: 3, seq: 10, val: usageView(10 + index, `cached ${id}`) } },
			},
		};
		return writeFile(join(cache, `${id}.json`), JSON.stringify(payload), 'utf8');
	}));
	const harness = host({ totals: { live: 120 } });
	await apply(harness.ctx);
	const handler = harness.routes.get('/api/usage-quota/snapshot');
	const res = response();
	await handler(request({ url: '/api/usage-quota/snapshot?archived=1' }), res);
	assert.equal(res.status, 200);
	const body = res.json();
	assert.equal(body.totals.sessions, total + 1, 'the route must not race the initial backfill');
	assert.equal(body.sessions.filter(session => session.sessionId.startsWith('cached-')).length, total);
	assert.equal(body.partial, false);
	await harness.dispose();
});

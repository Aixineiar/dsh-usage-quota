/**
 * Route admission: the delegated `connection` path, the fallback loopback
 * fence, and the write-only CSRF pair.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { admit, parseHostHeader, rejectionOf } from '../lib/http.js';

/**
 * One fake request.
 * @param options - method, headers, peer address, url.
 * @returns the request stub.
 */
function request(options = {}) {
	return {
		method: options.method ?? 'GET',
		url: options.url ?? '/api/usage-quota/snapshot',
		headers: options.headers ?? { host: '127.0.0.1:55255' },
		socket: { remoteAddress: options.remoteAddress ?? '127.0.0.1' },
	};
}

/** @returns a response stub that records what was written. */
function response() {
	return {
		status: 0,
		body: null,
		writeHead(status) {
			this.status = status;
			return this;
		},
		end(body) {
			this.body = body === undefined ? '' : body;
			return this;
		},
	};
}

/**
 * @param services - what `ctx.get(name)` should answer.
 * @returns a plugin-context stub.
 */
function context(services = {}) {
	return { get: name => services[name] };
}

test('the fallback fence admits a loopback peer on a loopback host', () => {
	const res = response();
	assert.equal(admit(context(), request(), res, { method: 'GET' }), true);
	assert.equal(res.status, 0);
});

test('the fallback fence refuses a remote peer, a foreign host and a cross-site origin', () => {
	const remote = response();
	assert.equal(admit(context(), request({ remoteAddress: '192.0.2.9' }), remote, { method: 'GET' }), false);
	assert.equal(remote.status, 403);
	const foreign = response();
	assert.equal(admit(context(), request({ headers: { host: 'attacker.example' } }), foreign, { method: 'GET' }), false);
	assert.equal(foreign.status, 403);
	const crossSite = response();
	assert.equal(admit(context(), request({ headers: { host: '127.0.0.1:55255', origin: 'http://attacker.example' } }), crossSite, { method: 'GET' }), false);
	assert.equal(crossSite.status, 403);
	const malformed = response();
	assert.equal(admit(context(), request({ headers: { host: 'not a host' } }), malformed, { method: 'GET' }), false);
	assert.equal(malformed.status, 403);
});

test('the fallback fence accepts the listener bind address on a LAN deployment', () => {
	const ctx = context({ webServer: { host: '192.0.2.5', protocol: 'http:' } });
	const res = response();
	assert.equal(admit(ctx, request({ remoteAddress: '192.0.2.5', headers: { host: '192.0.2.5:55255' } }), res, { method: 'GET' }), true);
});

test('a delegated connection decides trust, even for a trusted non-loopback host', () => {
	const ctx = context({ connection: { admit: () => ({ peer: {} }) } });
	const res = response();
	const req = request({ remoteAddress: '192.0.2.9', headers: { host: 'harness.internal:8443' } });
	assert.equal(rejectionOf(ctx, req), 0);
	assert.equal(admit(ctx, req, res, { method: 'GET' }), true);
});

test('connection.admit runs on a scope that injects its associated authentication service by its 0.4 key', () => {
	let injected = null;
	const child = { connection: { admit: () => ({ peer: {} }) } };
	const ctx = {
		get: () => undefined,
		inject(deps, callback) {
			injected = deps;
			callback(child);
			return () => {};
		},
	};
	assert.equal(rejectionOf(ctx, request()), 0);
	assert.deepEqual(injected, ['connection', 'connection:authentication']);
});

test('a delegated 403 is answered as forbidden', () => {
	const ctx = context({ connection: { admit: () => ({ rejection: 403 }) } });
	const res = response();
	assert.equal(admit(ctx, request(), res, { method: 'GET' }), false);
	assert.equal(res.status, 403);
	assert.match(res.body, /forbidden/);
});

test('a delegated 401 stays a refusal for a remote caller but not for this machine', () => {
	const ctx = context({ connection: { admit: () => ({ rejection: 401 }) } });
	const remote = response();
	assert.equal(admit(ctx, request({ remoteAddress: '192.0.2.9' }), remote, { method: 'GET' }), false);
	assert.equal(remote.status, 401);

	const local = response();
	assert.equal(admit(ctx, request(), local, { method: 'GET' }), true);
});

test('a connection service that throws is a refusal, not a crash', () => {
	const ctx = context({ connection: { admit: () => { throw new Error('boom'); } } });
	const res = response();
	assert.equal(admit(ctx, request(), res, { method: 'GET' }), false);
	assert.equal(res.status, 403);
});

test('a host on the older delegation wording still decides trust', () => {
	const ctx = context({ connection: { requestRejection: () => undefined } });
	assert.equal(rejectionOf(ctx, request()), 0);
	const forbidden = context({ connection: { requestRejection: () => 403 } });
	assert.equal(rejectionOf(forbidden, request()), 403);
	const legacyThrow = context({ connection: { requestRejection: () => { throw new Error('boom'); } } });
	assert.equal(rejectionOf(legacyThrow, request()), 403);
});

test('the running host admission call wins over the older wording', () => {
	const calls = [];
	const ctx = context({
		connection: {
			admit: () => {
				calls.push('admit');
				return { peer: {} };
			},
			requestRejection: () => {
				calls.push('requestRejection');
				return 403;
			},
		},
	});
	assert.equal(rejectionOf(ctx, request()), 0);
	assert.deepEqual(calls, ['admit']);
});

test('the method check runs before any trust decision', () => {
	const res = response();
	assert.equal(admit(context(), request({ method: 'POST' }), res, { method: 'GET' }), false);
	assert.equal(res.status, 405);
});

test('a write needs both the JSON content type and the action header', () => {
	const base = { host: '127.0.0.1:55255' };
	const put = (headers) => request({ method: 'PUT', headers: { ...base, ...headers } });

	const noType = response();
	assert.equal(admit(context(), put({}), noType, { method: 'PUT', write: true }), false);
	assert.equal(noType.status, 415);

	const noAction = response();
	assert.equal(admit(context(), put({ 'content-type': 'application/json' }), noAction, { method: 'PUT', write: true }), false);
	assert.equal(noAction.status, 403);

	const ok = response();
	assert.equal(admit(context(), put({ 'content-type': 'application/json; charset=utf-8', 'x-usage-quota-action': 'save' }), ok, { method: 'PUT', write: true }), true);
});

test('Host parsing keeps IPv6 and rejects junk', () => {
	assert.equal(parseHostHeader('127.0.0.1:55255'), '127.0.0.1');
	assert.equal(parseHostHeader('[::1]:55255'), '::1');
	assert.equal(parseHostHeader('[::1]'), '::1');
	assert.equal(parseHostHeader('localhost.'), 'localhost');
	assert.equal(parseHostHeader(''), null);
	assert.equal(parseHostHeader(undefined), null);
	assert.equal(parseHostHeader('a:b:c'), 'a:b:c');
});

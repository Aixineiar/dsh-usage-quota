/**
 * Admission and JSON writers for the usage-quota read model.
 *
 * Admission belongs to the host: `ctx.connection` is the one place that knows
 * this deployment's trust model (`--trusted-host` authorities, reverse-proxy
 * `Host` values, the browser-session cookie), and it already fences every other
 * `/api` route. This module therefore delegates to it and only keeps a fallback
 * fence for a host that mounts no `connection` service at all — there, loopback
 * really is the only supported way in.
 *
 * The delegation call moved: `connection.requestRejection(request)` answered
 * with a status code, the running host's `connection.admit(request)` answers
 * with the admitted Peer or with the status to refuse with. Both are tried in
 * that order, so one admission rule serves a host on either side of the move.
 *
 * The 401 case is relaxed for a loopback peer: an unauthenticated request from
 * this very machine is the local tooling path (a diagnostic `curl`, a second
 * window that has not exchanged its cookie yet), while a rebound page always
 * carries a foreign `Host` and is refused with 403 before authentication is
 * even considered. Cross-site and DNS-rebinding attacks stay blocked.
 *
 * Writes additionally require `content-type: application/json` and
 * `x-usage-quota-action: save`; a cross-site form post can set neither without
 * a preflight it would not survive.
 *
 * @module dsh-usage-quota/http
 */

/** Longest JSON body the price write route accepts. */
export const MAX_BODY_BYTES = 256 * 1024;

/** Bind addresses that accept any authority, so they never name one. */
const WILDCARD_HOSTS = new Set(['', '0.0.0.0', '::', '[::]']);

/**
 * One injected Connection scope per plugin context.
 *
 * DSH resolves a service's own sub-services through the calling fiber:
 * `connection.admit()` touches its `connection:authentication` associated
 * service, so calling it on a bare `ctx.get('connection')` from a sibling
 * plugin throws without an inject declaration. DSH 0.4 names associated
 * service keys with `:` (`connection:authentication`); property access on
 * `ctx` stays dotted, but the key passed to `ctx.inject` must use the new
 * spelling. Ask for a scope that injects both names once, keep it for the
 * plugin's lifetime, and fall back to the bare lookup only for older hosts
 * where `ctx.inject` is absent or the optional service is not mounted.
 */
const connectionScopes = new WeakMap();

/**
 * Resolve the Connection service on a fiber that also injects its
 * authentication sub-service.
 * @param ctx - plugin context.
 * @returns the Connection service, or `undefined` when the deployment has none.
 */
function connectionOf(ctx) {
	if (ctx === null || (typeof ctx !== 'object' && typeof ctx !== 'function')) return undefined;
	const cached = connectionScopes.get(ctx);
	if (cached !== undefined) {
		if (cached.value !== undefined) return cached.value;
		try {
			cached.value = ctx.get?.('connection');
		} catch {
			cached.value = undefined;
		}
		return cached.value;
	}
	const state = { value: undefined };
	connectionScopes.set(ctx, state);
	try {
		if (typeof ctx.inject === 'function') {
			ctx.inject(['connection', 'connection:authentication'], (child) => {
				state.value = child.connection;
				return () => {
					if (connectionScopes.get(ctx) === state) connectionScopes.delete(ctx);
				};
			});
		}
	} catch {
		// A context that cannot open a child scope keeps the bare lookup below.
	}
	if (state.value === undefined) {
		try {
			state.value = ctx.get?.('connection');
		} catch {
			state.value = undefined;
		}
	}
	return state.value;
}

/**
 * Open the injected Connection scope once during activation, so the first
 * request already has the fiber that may call `admit()`.
 * @param ctx - plugin context.
 */
export function primeConnection(ctx) {
	connectionOf(ctx);
}

/**
 * Is an address literal a loopback interface?
 * @param address - `socket.remoteAddress` or a parsed hostname.
 * @returns whether the literal is loopback (IPv4-mapped IPv6 normalized).
 */
export function isLoopbackAddress(address) {
	if (typeof address !== 'string') return false;
	const value = address.toLowerCase();
	if (value === '::1' || value === 'localhost') return true;
	const ipv4 = value.startsWith('::ffff:') ? value.slice(7) : value;
	const octets = ipv4.split('.');
	return octets.length === 4
		&& octets[0] === '127'
		&& octets.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

/**
 * Normalize one host literal for comparison: lower case, no IPv4-mapped IPv6
 * prefix, no `%zone` selector.
 * @param value - candidate literal.
 * @returns the normalized literal.
 */
function normalizeHostLiteral(value) {
	if (typeof value !== 'string') return '';
	let host = value.trim().toLowerCase();
	const zoneAt = host.indexOf('%');
	if (zoneAt !== -1) host = host.slice(0, zoneAt);
	if (host.startsWith('::ffff:')) host = host.slice(7);
	if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
	return host;
}

/**
 * Parse one `Host` header value without breaking bare or bracketed IPv6.
 * @param value - raw header value.
 * @returns the hostname, or `null` when the value is malformed.
 */
export function parseHostHeader(value) {
	if (typeof value !== 'string') return null;
	const host = value.trim().toLowerCase();
	if (host.length === 0) return null;
	if (host.startsWith('[')) {
		const close = host.indexOf(']');
		if (close <= 1) return null;
		const suffix = host.slice(close + 1);
		if (suffix !== '' && !/^:\d+$/.test(suffix)) return null;
		return host.slice(1, close);
	}
	const firstColon = host.indexOf(':');
	const lastColon = host.lastIndexOf(':');
	if (firstColon !== lastColon) return host;
	if (lastColon === -1) return host.replace(/\.$/, '');
	if (!/^\d+$/.test(host.slice(lastColon + 1))) return null;
	return host.slice(0, lastColon).replace(/\.$/, '');
}

/**
 * The listener's own bind address, when it names one.
 * @param ctx - plugin context.
 * @returns a normalized literal, or `''` for a wildcard/unknown bind.
 */
function bindHostOf(ctx) {
	try {
		const raw = ctx.get('webServer')?.host;
		if (typeof raw !== 'string') return '';
		const normalized = normalizeHostLiteral(raw);
		return WILDCARD_HOSTS.has(normalized) ? '' : normalized;
	} catch {
		return '';
	}
}

/**
 * Does one hostname name this machine as far as the fallback fence knows?
 * @param hostname - parsed host name.
 * @param bindHost - the listener's bind address, or `''`.
 * @returns whether the name is local.
 */
function isLocalHostName(hostname, bindHost) {
	if (hostname === 'localhost' || isLoopbackAddress(hostname)) return true;
	return bindHost !== '' && hostname === bindHost;
}

/**
 * Did a browser page on another origin issue this request?
 * @param req - Node request.
 * @param bindHost - the listener's bind address, or `''`.
 * @returns whether the caller looks cross-site.
 */
function isCrossSite(req, bindHost) {
	const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
	if (origin !== '') {
		try {
			const hostname = normalizeHostLiteral(new URL(origin).hostname);
			return !isLocalHostName(hostname, bindHost);
		} catch {
			return true;
		}
	}
	const site = typeof req.headers?.['sec-fetch-site'] === 'string' ? req.headers['sec-fetch-site'] : '';
	return site === 'cross-site' || site === 'same-site';
}

/**
 * The fence used when no `connection` service exists: loopback, or the
 * listener's own bind address, and never a foreign origin.
 * @param ctx - plugin context.
 * @param req - Node request.
 * @returns `0` when admitted, else the status to answer with.
 */
function loopbackRejection(ctx, req) {
	const hostname = parseHostHeader(req.headers.host);
	if (hostname === null) return 403;
	const bindHost = bindHostOf(ctx);
	const peer = normalizeHostLiteral(req.socket?.remoteAddress);
	const peerOk = isLoopbackAddress(peer) || (bindHost !== '' && peer === bindHost);
	if (!peerOk || !isLocalHostName(hostname, bindHost)) return 403;
	if (isCrossSite(req, bindHost)) return 403;
	return 0;
}

/**
 * Turn one host refusal into the status this bundle answers with.
 *
 * An unauthenticated caller on this very machine stays welcome; see the module
 * note. A foreign authority never reaches this branch, because the host's own
 * source policy has already refused it by `Host` and `Origin`.
 * @param rejection - status the host would answer with, or `undefined` when it admitted the request.
 * @param req - Node request.
 * @returns `0` when the request may proceed, else the status to answer with.
 */
function refusalOf(rejection, req) {
	if (rejection === undefined) return 0;
	if (rejection === 401 && isLoopbackAddress(normalizeHostLiteral(req.socket?.remoteAddress))) return 0;
	return rejection;
}

/**
 * Decide whether one request may reach this bundle's routes.
 * @param ctx - plugin context; `connection` is used when present.
 * @param req - Node request.
 * @returns `0` when admitted, else the status code to answer with.
 */
export function rejectionOf(ctx, req) {
	const connection = connectionOf(ctx);
	if (connection !== undefined && connection !== null && typeof connection.admit === 'function') {
		let admission;
		try {
			admission = connection.admit(req);
		} catch {
			return 403;
		}
		return refusalOf(admission?.rejection, req);
	}
	if (connection !== undefined && connection !== null && typeof connection.requestRejection === 'function') {
		let rejection;
		try {
			rejection = connection.requestRejection(req);
		} catch {
			return 403;
		}
		return refusalOf(rejection, req);
	}
	return loopbackRejection(ctx, req);
}

/**
 * Write one JSON response.
 * @param res - Node response.
 * @param status - HTTP status.
 * @param value - JSON-serializable body.
 */
export function json(res, status, value) {
	const body = JSON.stringify(value);
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store',
		'content-length': Buffer.byteLength(body),
		'x-content-type-options': 'nosniff',
	});
	res.end(body);
}

/**
 * Write a bounded, secret-free error response.
 * @param res - Node response.
 * @param status - HTTP status.
 * @param code - stable machine code.
 * @param detail - optional extra data that never contains internal exception text.
 */
export function fail(res, status, code, detail) {
	json(res, status, { ok: false, error: code, ...(detail === undefined ? {} : { detail }) });
}

/**
 * Admit one request: method, host trust, and — for a write — the CSRF pair.
 * @param ctx - plugin context.
 * @param req - Node request.
 * @param res - Node response.
 * @param options - expected method and whether this is a write.
 * @returns `true` when the caller may proceed; a response was already written otherwise.
 */
export function admit(ctx, req, res, options) {
	const method = options?.method ?? 'GET';
	if (req.method !== method) {
		fail(res, 405, 'method-not-allowed');
		return false;
	}
	const rejection = rejectionOf(ctx, req);
	if (rejection !== 0) {
		fail(res, rejection, rejection === 401 ? 'unauthenticated' : 'forbidden');
		return false;
	}
	if (options?.write === true) {
		const contentType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '';
		if (!contentType.toLowerCase().startsWith('application/json')) {
			fail(res, 415, 'content-type');
			return false;
		}
		if (req.headers['x-usage-quota-action'] !== 'save') {
			fail(res, 403, 'action-header');
			return false;
		}
	}
	return true;
}

/**
 * Read a bounded UTF-8 JSON body.
 * @param req - Node request.
 * @param limit - byte ceiling.
 * @returns the parsed value.
 * @throws when the body is too large, malformed, or not valid JSON.
 */
export async function readJsonBody(req, limit = MAX_BODY_BYTES) {
	const chunks = [];
	let total = 0;
	for await (const chunk of req) {
		total += chunk.length;
		if (total > limit) throw new Error('body-too-large');
		chunks.push(chunk);
	}
	if (total === 0) return null;
	const text = Buffer.concat(chunks).toString('utf8');
	return JSON.parse(text);
}

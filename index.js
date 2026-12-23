/**
 * Host half of the usage-quota bundle.
 *
 * Responsibilities:
 *   - register the `usageQuotaByModel` session projection (per-model tokens,
 *     30-day day totals, hour-of-week bands for peak/off-peak pricing),
 *   - serve the corpus snapshot the usage page renders; `?archived=1` folds in
 *     the sessions the archive kept after the log dropped them,
 *   - persist the price document (rates plus weekday/time periods).
 *
 * The browser half owns all rendering; this file never writes UI.
 *
 * @module dsh-usage-quota
 */

import { createArchiveStore } from './lib/archive.js';
import { isExcludedRow } from './lib/exclude.js';
import { admit, fail, json, primeConnection, readJsonBody } from './lib/http.js';
import { createModelCatalog } from './lib/models.js';
import { createPricesStore } from './lib/prices.js';
import { usageQuotaProjectionDefinition } from './lib/projection.js';
import { createRecovery } from './lib/recover.js';
import { sessionRowOf } from './lib/row.js';
import { MODELS_PATH, PRICES_PATH, PROJECTION_KEY, SNAPSHOT_PATH } from './lib/shared.js';
import { createSnapshotSource } from './lib/snapshot.js';

/** Routes served by this bundle. */
export { MODELS_PATH, PRICES_PATH, SNAPSHOT_PATH };

/** Delay between two archive writes triggered by live traffic. */
const ARCHIVE_FLUSH_MS = 4_000;

/** How often the projection cache is rescanned for sessions that went away. */
const RECOVERY_INTERVAL_MS = 5 * 60_000;

/** Services this plugin cannot run without. */
export const inject = ['sessionProjections', 'webServer'];

/**
 * Plugin entry point.
 * @param ctx - host plugin context.
 */
export async function apply(ctx) {
	// One archive for the whole plugin: the live capture, the recovery sweep and
	// the snapshot reader all write and read the same log.
	const archive = createArchiveStore(ctx);
	const prices = createPricesStore(ctx);
	let recovery = null;
	const snapshot = createSnapshotSource(ctx, archive, {
		// The first snapshot waits a bounded time for the initial backfill. An
		// expired wait is reported as `partial`; a later sweep completion marks
		// the archive revision so an ordinary read picks the recovered rows up.
		waitForRecovery: () => (recovery === null ? false : recovery.waitForFirstSweep()),
	});
	const catalog = createModelCatalog(ctx);
	recovery = createRecovery(ctx, archive, {
		onSweepComplete: (written) => {
			if (written > 0) snapshot.markArchiveDirty();
		},
	});
	// DSH resolves `connection.admit()`'s `connection:authentication` associated
	// service through the caller's fiber; establish that fiber before the first
	// request can arrive.
	primeConnection(ctx);
	let flushTimer = null;

	/** Coalesce archive writes: a busy turn must not rewrite the log per event. */
	function scheduleFlush() {
		if (flushTimer !== null) return;
		flushTimer = setTimeout(() => {
			flushTimer = null;
			void archive.flush();
		}, ARCHIVE_FLUSH_MS);
		if (typeof flushTimer.unref === 'function') flushTimer.unref();
	}

	/**
	 * Archive one session's numbers straight from the change feed. This is the
	 * capture that makes deletion harmless: the record is written moments after
	 * the tokens exist, not when someone opens the page.
	 * @param session - the Session that changed.
	 * @param view - the new `usageQuotaByModel` value.
	 */
	function capture(session, view) {
		const id = typeof session?.id === 'string' ? session.id : (typeof session?.header?.id === 'string' ? session.header.id : '');
		const row = sessionRowOf(id, view, session?.header ?? null, null, true);
		if (row === null || row.total === 0) return;
		// A side chat is a throwaway session; it never enters the archive.
		if (isExcludedRow(row)) return;
		const outcome = archive.upsert([row]);
		if (outcome === 'changed') {
			scheduleFlush();
			return;
		}
		if (outcome !== 'not-ready') return;
		// The log is still being read: queue the record behind it so the first
		// events after a plugin reload reach the archive.
		void archive.load()
			.then(() => {
				if (archive.upsert([row]) === 'changed') scheduleFlush();
			})
			.catch((error) => {
				ctx.logger?.warn?.(`usage-quota: archiving a session failed (${error instanceof Error ? error.message : String(error)})`);
			});
	}

	/**
	 * Serve the host's registered-model catalog for the price page.
	 * @param req - Node request.
	 * @param res - Node response.
	 */
	async function serveModels(req, res) {
		if (!admit(ctx, req, res, { method: 'GET' })) return;
		try {
			const url = new URL(req.url ?? MODELS_PATH, 'http://127.0.0.1');
			const value = await catalog.read({ force: url.searchParams.get('refresh') === '1' });
			json(res, 200, value);
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: model catalog failed (${error instanceof Error ? error.message : String(error)})`);
			fail(res, 500, 'internal');
		}
	}

	/**
	 * Serve the aggregated usage snapshot.
	 * @param req - Node request.
	 * @param res - Node response.
	 */
	async function serveSnapshot(req, res) {
		if (!admit(ctx, req, res, { method: 'GET' })) return;
		try {
			const url = new URL(req.url ?? SNAPSHOT_PATH, 'http://127.0.0.1');
			const force = url.searchParams.get('refresh') === '1';
			const archived = url.searchParams.get('archived') === '1';
			const value = await snapshot.read({ force, archived });
			json(res, 200, value);
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: snapshot failed (${error instanceof Error ? error.message : String(error)})`);
			fail(res, 500, 'internal');
		}
	}

	/**
	 * Read or replace the price document.
	 * @param req - Node request.
	 * @param res - Node response.
	 */
	async function servePrices(req, res) {
		if (req.method === 'PUT') {
			if (!admit(ctx, req, res, { method: 'PUT', write: true })) return;
			let body;
			try {
				body = await readJsonBody(req);
			} catch (error) {
				fail(res, error instanceof Error && error.message === 'body-too-large' ? 413 : 400, 'invalid-body');
				return;
			}
			try {
				const result = await prices.save(body);
				if (!result.ok) {
					if (result.error === 'prices-unreadable') {
						fail(res, 422, 'prices-unreadable');
						return;
					}
					json(res, 422, { ok: false, error: result.error, detail: result.detail ?? null });
					return;
				}
				json(res, 200, { ok: true, doc: result.doc });
			} catch (error) {
				ctx.logger?.warn?.(`usage-quota: writing prices failed (${error instanceof Error ? error.message : String(error)})`);
				fail(res, 500, 'internal');
			}
			return;
		}
		if (!admit(ctx, req, res, { method: 'GET' })) return;
		try {
			const result = await prices.load();
			if (!result.ok) {
				fail(res, 422, 'prices-unreadable');
				return;
			}
			json(res, 200, { ok: true, doc: result.doc, file: prices.path });
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: reading prices failed (${error instanceof Error ? error.message : String(error)})`);
			fail(res, 500, 'internal');
		}
	}

	/**
	 * One route registration.
	 *
	 * `auth: 'anonymous'` keeps the host's per-route credential gate out of the
	 * way — the host still runs the deployment's source policy for it (the
	 * `webserver/authorize` hook refuses a foreign `Host`/`Origin` before the
	 * handler), while the credential decision belongs to `admit()` in
	 * `lib/http.js`. That admission is the same `connection` call the host makes,
	 * plus the documented loopback relaxation for local tooling; a route-level
	 * `required` would answer every peer before the handler and take that
	 * documented path — and a loopback reverse proxy that does not forward the
	 * credential — away.
	 * @param path - absolute route path.
	 * @param handler - Node request handler.
	 * @returns the route registration.
	 */
	function routeOf(path, handler) {
		return { kind: 'exact', path, handler, auth: 'anonymous' };
	}

	ctx.effect(
		() => ctx.webServer.register(routeOf(SNAPSHOT_PATH, serveSnapshot)),
		'usage-quota: snapshot route',
	);
	ctx.effect(
		() => ctx.webServer.register(routeOf(PRICES_PATH, servePrices)),
		'usage-quota: prices route',
	);
	ctx.effect(
		() => ctx.webServer.register(routeOf(MODELS_PATH, serveModels)),
		'usage-quota: models route',
	);
	ctx.effect(
		() => ctx.sessionProjections.onEventChanged((session, changes) => {
			// Invalidate only this session's observation and raise a dirty flag;
			// the memo itself stays until the rebuild interval allows a refresh.
			const sessionId = typeof session?.id === 'string'
				? session.id
				: (typeof session?.header?.id === 'string' ? session.header.id : '');
			snapshot.markDirty(sessionId);
			for (const change of Array.isArray(changes) ? changes : []) {
				if (change?.key !== PROJECTION_KEY) continue;
				try {
					capture(session, change.val);
				} catch (error) {
					ctx.logger?.warn?.(`usage-quota: archiving a session failed (${error instanceof Error ? error.message : String(error)})`);
				}
			}
		}),
		'usage-quota: archive capture',
	);
	ctx.effect(() => {
		// Load once by itself: reading the log is also what drops records that no
		// longer belong in it, so the cleanup must not wait for a recovery pass.
		void archive.load().catch((error) => {
			ctx.logger?.warn?.(`usage-quota: opening the session archive failed (${error instanceof Error ? error.message : String(error)})`);
		});
		// First run also backfills: sessions that predate this plugin — including
		// ones deleted before it was installed — are recovered from the host's own
		// projection cache.
		void recovery.sweep().catch((error) => {
			ctx.logger?.warn?.(`usage-quota: recovery sweep failed (${error instanceof Error ? error.message : String(error)})`);
		});
		const timer = setInterval(() => {
			void recovery.sweep().catch((error) => {
				ctx.logger?.warn?.(`usage-quota: recovery sweep failed (${error instanceof Error ? error.message : String(error)})`);
			});
		}, RECOVERY_INTERVAL_MS);
		if (typeof timer.unref === 'function') timer.unref();
		// An async disposer is awaited by the host fiber, so the last increments
		// reach the log before the plugin is gone. The load is awaited first: a
		// capture taken before the log was readable is queued behind that same
		// promise, and its upsert runs before this continuation.
		return async () => {
			clearInterval(timer);
			if (flushTimer !== null) {
				clearTimeout(flushTimer);
				flushTimer = null;
			}
			await archive.load();
			await archive.flush();
		};
	}, 'usage-quota: archive recovery');

	// Registration resolves before any client can read the unit, so awaiting it
	// here is what keeps the first page load from showing an empty table.
	await ctx.sessionProjections.register(usageQuotaProjectionDefinition());
}

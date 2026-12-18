		//#region stores
		import {
			PRICES_STORAGE_KEY,
			SCOPE_STORAGE_KEY,
			SCOPE_VALUES,
			HEAT_STORAGE_KEY,
			WEEK_MONTH_VALUES,
			SPAN_STORAGE_KEY,
			ARCHIVE_STORAGE_KEY,
			ARCHIVE_VALUES,
			MODEL_ORDER_STORAGE_KEY,
			ORDER_VALUES,
			SESSION_ORDER_STORAGE_KEY,
			PAGE_SIZE_STORAGE_KEY,
			PAGE_SIZES,
			DEFAULT_PAGE_SIZE,
			PRICES_MODEL_STORAGE_KEY,
		} from './constants.js';
		import { setActiveCurrency } from './format.js';
		import {
			PRICES_VERSION,
			PRICES_UNIT,
			DEFAULT_CURRENCY,
			PRICES_PATH,
			SNAPSHOT_PATH,
			MODELS_PATH,
		} from '../../lib/shared.js';

		/**
		 * The host's snapshot store: one value, one subscriber list, and exactly the
		 * shape `useSyncExternalStore` asks for. A build without the module falls
		 * back to a local copy of the same three methods, so no page loses its
		 * reactivity.
		 * @param initial - first value.
		 * @returns `{getSnapshot, subscribe, set}`.
		 */
		var createSnapshotStore = (function () {
			var kit = null;
			try {
				kit = require('@deepseek-ai/dsh-client-store');
			} catch (error) {
				kit = null;
			}
			if (kit !== null && kit !== undefined && typeof kit.createSnapshotStore === 'function') return kit.createSnapshotStore;
			return function localSnapshotStore(initial) {
				var value = initial;
				var listeners = new Set();
				return {
					getSnapshot: function () {
						return value;
					},
					subscribe: function (listener) {
						listeners.add(listener);
						return function () {
							listeners.delete(listener);
						};
					},
					set: function (next) {
						if (next === value) return;
						value = next;
						listeners.forEach(function (listener) {
							listener();
						});
					},
				};
			};
		})();

		/**
		 * Replace some fields of the record a snapshot store holds, notifying only
		 * when a field really changed.
		 * @param store - snapshot store holding a record.
		 * @param patch - fields to replace.
		 */
		function patchRecord(store, patch) {
			var current = store.getSnapshot();
			var next = null;
			for (var key in patch) {
				if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
				if (current[key] === patch[key]) continue;
				if (next === null) {
					next = {};
					for (var field in current) {
						if (Object.prototype.hasOwnProperty.call(current, field)) next[field] = current[field];
					}
				}
				next[key] = patch[key];
			}
			if (next !== null) store.set(next);
		}

		/** Sidebar-facing live value of the open session's model. */
		var trackerStore = createSnapshotStore({
			hasModel: false,
			sessionId: null,
			provider: null,
			model: null,
			total: 0,
			buckets: null,
			bands: null,
			bandCount: 0,
			title: null,
		});

		/** @param listener - change callback. @returns an unsubscribe function. */
		function trackerSubscribe(listener) {
			return trackerStore.subscribe(listener);
		}

		/** @returns the current tracker value. */
		function trackerSnapshot() {
			return trackerStore.getSnapshot();
		}

		/**
		 * Publish the open session's model usage; identical values are ignored so
		 * the sidebar does not re-render on every streamed token.
		 * @param next - next value.
		 */
		function trackerSet(next) {
			var current = trackerStore.getSnapshot();
			if (current.hasModel === next.hasModel
				&& current.sessionId === next.sessionId
				&& current.provider === next.provider
				&& current.model === next.model
				&& current.total === next.total
				&& current.title === next.title
				&& current.bandCount === next.bandCount) {
				return;
			}
			trackerStore.set(next);
		}

		/**
		 * Price document store.
		 *
		 * `loaded` is what makes the price page honest: until the host has answered
		 * once for this page view, the draft is built from the local cache or an
		 * empty document, and saving it would overwrite the real file with numbers
		 * the user never saw.
		 */
		var pricesStore = createSnapshotStore({ doc: null, status: 'idle', error: null, errorCode: null, file: null, loaded: false });

		/** @param listener - change callback. @returns an unsubscribe function. */
		function pricesSubscribe(listener) {
			return pricesStore.subscribe(listener);
		}

		/** @returns the current price document (never `null` after bootstrap). */
		function pricesSnapshot() {
			return pricesStore.getSnapshot().doc;
		}

		/** @returns the whole price record: document, status, error and file path. */
		function pricesRecord() {
			return pricesStore.getSnapshot();
		}

		/**
		 * Patch the price record and keep the money formatter on the same currency
		 * the document declares.
		 * @param patch - partial store patch.
		 */
		function pricesPatch(patch) {
			if (patch.doc !== undefined) setActiveCurrency(patch.doc === null ? DEFAULT_CURRENCY : patch.doc.currency);
			patchRecord(pricesStore, patch);
		}

		/** @returns an empty price document. */
		function emptyDoc() {
			return { version: PRICES_VERSION, currency: DEFAULT_CURRENCY, unit: PRICES_UNIT, models: {} };
		}

		/** @returns the localStorage handle, or `null` when unavailable. */
		function storage() {
			try {
				return typeof localStorage === 'object' && localStorage !== null ? localStorage : null;
			} catch (error) {
				return null;
			}
		}

		/** Bootstrap the price document from the local cache, then from the host. */
		function bootstrapPrices() {
			var store = storage();
			if (store !== null) {
				try {
					var cached = store.getItem(PRICES_STORAGE_KEY);
					if (typeof cached === 'string' && cached !== '') {
						var parsed = JSON.parse(cached);
						if (parsed !== null && typeof parsed === 'object' && parsed.models !== null && typeof parsed.models === 'object') {
							pricesPatch({ doc: parsed });
						}
					}
				} catch (error) {
					// A corrupt cache only costs one round trip.
				}
			}
			if (pricesRecord().doc === null) pricesPatch({ doc: emptyDoc() });
			void loadPrices();
		}

		/**
		 * One JSON round trip with the shared accept header, a bounded wait and a
		 * tolerant body read.
		 *
		 * The deadline bounds the wait so a host that never answers (a stalled
		 * build, a dropped socket) cannot leave the page in a permanent loading
		 * state that also disables the refresh button.
		 * @param path - request path.
		 * @param init - optional fetch init.
		 * @returns `{ok, data}`; `data` is `null` when the body was not JSON.
		 */
		async function requestJson(path, init) {
			var options = init === undefined ? { headers: { accept: 'application/json' } } : {};
			if (init !== undefined) {
				for (var key in init) {
					if (Object.prototype.hasOwnProperty.call(init, key)) options[key] = init[key];
				}
			}
			// A deadline needs a host that has one; without it the request is still
			// bounded by the service worker/socket, so the guard is best-effort.
			if (typeof AbortSignal === 'function' && typeof AbortSignal.timeout === 'function') {
				options.signal = AbortSignal.timeout(15000);
			}
			var response = await fetch(path, options);
			var data = null;
			try {
				data = await response.json();
			} catch (error) {
				data = null;
			}
			return { ok: response.ok === true, data: data };
		}

		/**
		 * Cache the price document locally so the page paints before the host answers.
		 * @param doc - price document.
		 */
		function cachePrices(doc) {
			var store = storage();
			if (store === null) return;
			try {
				store.setItem(PRICES_STORAGE_KEY, JSON.stringify(doc));
			} catch (error) {
				// Quota failures are not fatal for a cache.
			}
		}

		/**
		 * Fetch the host's price document.
		 * Only HTTP 2xx + `{ok:true, doc}` marks the store `loaded`. A corrupt or
		 * unreadable file (HTTP 422 `{ok:false,error:'prices-unreadable'}`) leaves
		 * `loaded:false`, exposes a localized error and never replaces the document
		 * with a fabricated empty table, so saving stays disabled until a read
		 * succeeds.
		 * @returns whether the read produced a document.
		 */
		async function loadPrices() {
			pricesPatch({ status: 'loading', error: null, errorCode: null });
			try {
				var result = await requestJson(PRICES_PATH);
				var payload = result.data;
				if (result.ok === true && payload !== null && typeof payload === 'object' && payload.ok === true
					&& payload.doc !== null && typeof payload.doc === 'object') {
					pricesPatch({
						doc: payload.doc,
						status: 'ready',
						error: null,
						errorCode: null,
						loaded: true,
						file: typeof payload.file === 'string' ? payload.file : pricesRecord().file,
					});
					cachePrices(payload.doc);
					return true;
				}
				var code = payload !== null && typeof payload === 'object' && typeof payload.error === 'string' ? payload.error : null;
				pricesPatch({
					status: 'error',
					error: code === 'prices-unreadable' ? 'error.pricesUnreadable' : 'error.prices',
					errorCode: code,
					loaded: false,
				});
				return false;
			} catch (error) {
				pricesPatch({ status: 'error', error: 'error.prices', errorCode: null, loaded: false });
				return false;
			}
		}

		/** In-flight save: concurrent callers share one PUT and one result. */
		var savePricesInFlight = null;

		/**
		 * Persist one draft price document. Only one PUT may be in flight: a
		 * second call (double click, two handlers) joins the running save instead
		 * of sending another body. The in-flight slot clears when the request
		 * settles, so a failed save can be retried and a later edit can save again.
		 * @param payload - host-shaped price document.
		 * @returns `{ok:true}` or `{ok:false, error, detail}`.
		 */
		function savePrices(payload) {
			if (savePricesInFlight !== null) return savePricesInFlight;
			var run = (async function () {
				pricesPatch({ status: 'saving', error: null, errorCode: null });
				try {
					var result = await requestJson(PRICES_PATH, {
						method: 'PUT',
						headers: {
							'content-type': 'application/json',
							'x-usage-quota-action': 'save',
						},
						body: JSON.stringify(payload),
					});
					var data = result.data;
					if (result.ok === true && data !== null && typeof data === 'object' && data.ok === true) {
						if (data.doc !== null && typeof data.doc === 'object') {
							pricesPatch({ doc: data.doc, status: 'ready', error: null, errorCode: null, loaded: true });
							cachePrices(data.doc);
						} else {
							await loadPrices();
						}
						return { ok: true };
					}
					var code = data !== null && typeof data === 'object' && typeof data.error === 'string' ? data.error : null;
					var unreadable = code === 'prices-unreadable';
					pricesPatch({
						status: 'error',
						error: unreadable ? 'error.pricesUnreadable' : 'error.save',
						errorCode: code,
						loaded: unreadable ? false : pricesRecord().loaded === true,
					});
					return {
						ok: false,
						error: code === null || code === '' ? 'error.save' : code,
						detail: data !== null && typeof data === 'object' && data.detail !== undefined ? data.detail : null,
					};
				} catch (error) {
					pricesPatch({ status: 'error', error: 'error.save', errorCode: null });
					return { ok: false, error: 'error.save', detail: null };
				} finally {
					savePricesInFlight = null;
				}
			})();
			savePricesInFlight = run;
			return run;
		}

		/** Snapshot store shared by both pages. */
		var snapsStore = createSnapshotStore({
			value: null,
			loading: false,
			error: null,
			fetchedAt: 0,
			mode: null,
			queued: false,
		});

		/** @param listener - change callback. @returns an unsubscribe function. */
		function snapsSubscribe(listener) {
			return snapsStore.subscribe(listener);
		}

		/** @returns the current snapshot value. */
		function snapsSnapshot() {
			return snapsStore.getSnapshot().value;
		}

		/** @returns the whole snapshot record: value, loading, error, fetchedAt. */
		function snapsRecord() {
			return snapsStore.getSnapshot();
		}

		/** @param patch - partial store patch. */
		function snapsPatch(patch) {
			patchRecord(snapsStore, patch);
		}

		/**
		 * Fetch the corpus snapshot for the current archive scope.
		 * @param force - bypass the host's reuse window.
		 */
		async function loadSnapshot(force) {
			if (snapsRecord().loading) {
				// A scope switch during a fetch must not be dropped: run again once
				// this one settles.
				snapsPatch({ queued: true });
				return;
			}
			var mode = archiveStored();
			snapsPatch({ loading: true, error: null, queued: false });
			try {
				var query = [];
				if (force) query.push('refresh=1');
				query.push('archived=' + (mode === 'include' ? '1' : '0'));
				var result = await requestJson(SNAPSHOT_PATH + '?' + query.join('&'));
				var payload = result.data;
				if (payload !== null && typeof payload === 'object' && payload.ok === true) {
					if (archiveStored() === mode) {
						snapsPatch({ value: payload, loading: false, error: null, fetchedAt: Date.now(), mode: mode });
					} else {
						snapsPatch({ loading: false, queued: true });
					}
				} else {
					snapsPatch({ loading: false, error: payload !== null && typeof payload === 'object' && payload.error === 'unavailable' ? 'warn.noSessionQuery' : 'error.snapshot' });
				}
			} catch (error) {
				snapsPatch({ loading: false, error: 'error.snapshot' });
			}
			if (snapsRecord().queued === true) {
				snapsPatch({ queued: false });
				void loadSnapshot(true);
			}
		}

		/** Sidebar measurement scope: one session, or the whole corpus. */
		var settingsStore = createSnapshotStore({ scope: 'session' });

		/** @param listener - change callback. @returns an unsubscribe function. */
		function settingsSubscribe(listener) {
			return settingsStore.subscribe(listener);
		}

		/** @returns the current settings object (stable between changes). */
		function settingsSnapshot() {
			return settingsStore.getSnapshot();
		}

		/**
		 * Read one remembered two-state choice.
		 * @param key - storage key.
		 * @param allowed - the values this choice accepts.
		 * @param fallback - value used when nothing valid is stored.
		 * @returns the stored value, or `fallback`.
		 */
		function prefOf(key, allowed, fallback) {
			var store = storage();
			if (store === null) return fallback;
			try {
				var value = store.getItem(key);
				return allowed.indexOf(value) === -1 ? fallback : value;
			} catch (error) {
				return fallback;
			}
		}

		/**
		 * Persist one remembered two-state choice.
		 * @param key - storage key.
		 * @param value - the value to store; anything unaccepted stores `allowed[0]`.
		 * @param allowed - the values this choice accepts.
		 */
		function prefSave(key, value, allowed) {
			var store = storage();
			if (store === null) return;
			try {
				store.setItem(key, allowed.indexOf(value) === -1 ? allowed[0] : value);
			} catch (error) {
				// A failed cache only loses the preference on reload.
			}
		}

		/**
		 * Read one remembered free-form choice — a route key, a number, anything
		 * whose set of valid values is not known in advance.
		 * @param key - storage key.
		 * @param fallback - value used when nothing is stored.
		 * @returns the stored string, or `fallback`.
		 */
		function textOf(key, fallback) {
			var store = storage();
			if (store === null) return fallback;
			try {
				var value = store.getItem(key);
				return typeof value === 'string' && value !== '' ? value : fallback;
			} catch (error) {
				return fallback;
			}
		}

		/**
		 * Persist one free-form choice; an empty value forgets the key instead of
		 * storing a blank that would read back as a selection.
		 * @param key - storage key.
		 * @param value - the value to store.
		 */
		function textSave(key, value) {
			var store = storage();
			if (store === null) return;
			try {
				if (typeof value === 'string' && value !== '') store.setItem(key, value);
				else store.removeItem(key);
			} catch (error) {
				// A failed cache only loses the preference on reload.
			}
		}

		/** @returns the remembered sidebar scope; `'session'` when nothing is stored. */
		function scopeStored() {
			return prefOf(SCOPE_STORAGE_KEY, SCOPE_VALUES, 'session');
		}

		/**
		 * Switch the sidebar scope and persist the choice locally.
		 * @param scope - `'session'` or `'total'`.
		 */
		function setScope(scope) {
			var next = scope === 'total' ? 'total' : 'session';
			if (settingsSnapshot().scope === next) return;
			settingsStore.set({ scope: next });
			prefSave(SCOPE_STORAGE_KEY, next, SCOPE_VALUES);
		}

		/** Read the persisted scope before the first render. */
		function bootstrapScope() {
			settingsStore.set({ scope: scopeStored() });
		}

		/** @returns the remembered heat view; `'week'` when nothing is stored. */
		function heatModeStored() {
			return prefOf(HEAT_STORAGE_KEY, WEEK_MONTH_VALUES, 'week');
		}

		/** @param mode - `'week'` or `'month'`. */
		function heatModeSave(mode) {
			prefSave(HEAT_STORAGE_KEY, mode, WEEK_MONTH_VALUES);
		}

		/** @returns the remembered chart span; `'month'` when nothing is stored. */
		function spanModeStored() {
			return prefOf(SPAN_STORAGE_KEY, WEEK_MONTH_VALUES, 'month');
		}

		/** @param mode - `'week'` (7 days) or `'month'` (30 days). */
		function spanModeSave(mode) {
			prefSave(SPAN_STORAGE_KEY, mode, WEEK_MONTH_VALUES);
		}

		/** @returns the remembered archive scope; `'include'` when nothing is stored. */
		function archiveStored() {
			return prefOf(ARCHIVE_STORAGE_KEY, ARCHIVE_VALUES, 'include');
		}

		/** @param mode - `'include'` or `'exclude'`. */
		function archiveSave(mode) {
			prefSave(ARCHIVE_STORAGE_KEY, mode, ARCHIVE_VALUES);
		}

		/** @returns the remembered order of the model table; `'tokens'` by default. */
		function modelOrderStored() {
			return prefOf(MODEL_ORDER_STORAGE_KEY, ORDER_VALUES, 'tokens');
		}

		/** @param mode - `'time'` or `'tokens'`. */
		function modelOrderSave(mode) {
			prefSave(MODEL_ORDER_STORAGE_KEY, mode, ORDER_VALUES);
		}

		/** @returns the remembered order of the session table; `'tokens'` by default. */
		function sessionOrderStored() {
			return prefOf(SESSION_ORDER_STORAGE_KEY, ORDER_VALUES, 'tokens');
		}

		/** @param mode - `'time'` or `'tokens'`. */
		function sessionOrderSave(mode) {
			prefSave(SESSION_ORDER_STORAGE_KEY, mode, ORDER_VALUES);
		}

		/** @returns the remembered rows per page; the card's default when unset. */
		function pageSizeStored() {
			var value = Number(textOf(PAGE_SIZE_STORAGE_KEY, ''));
			return PAGE_SIZES.indexOf(value) === -1 ? DEFAULT_PAGE_SIZE : value;
		}

		/** @param size - one of `PAGE_SIZES`. */
		function pageSizeSave(size) {
			var value = Number(size);
			textSave(PAGE_SIZE_STORAGE_KEY, String(PAGE_SIZES.indexOf(value) === -1 ? DEFAULT_PAGE_SIZE : value));
		}

		/** @returns the remembered model on the price page; `''` when unset. */
		function pricesModelStored() {
			return textOf(PRICES_MODEL_STORAGE_KEY, '');
		}

		/** @param key - route key, or `''` to forget the selection. */
		function pricesModelSave(key) {
			textSave(PRICES_MODEL_STORAGE_KEY, key);
		}

		/** Host registered-model catalog for the price page dropdown. */
		var catalogStore = createSnapshotStore({ value: null, loading: false, error: null });

		/** @param listener - change callback. @returns an unsubscribe function. */
		function catalogSubscribe(listener) {
			return catalogStore.subscribe(listener);
		}

		/** @returns the current catalog state (the same object until it changes). */
		function catalogSnapshot() {
			return catalogStore.getSnapshot();
		}

		/** @returns the current catalog record. */
		function catalogRecord() {
			return catalogStore.getSnapshot();
		}

		/**
		 * Merge one catalog update and notify.
		 * @param patch - partial state.
		 */
		function catalogPatch(patch) {
			patchRecord(catalogStore, patch);
		}

		/** Fetch the host's registered-model catalog once. */
		async function loadModels(force) {
			if (catalogRecord().loading) return;
			catalogPatch({ loading: true, error: null });
			try {
				var result = await requestJson(MODELS_PATH + (force ? '?refresh=1' : ''));
				var payload = result.data;
				if (payload !== null && typeof payload === 'object' && payload.ok === true) {
					catalogPatch({ value: payload, loading: false, error: null });
				} else {
					catalogPatch({
						loading: false,
						error: payload !== null && typeof payload === 'object' && payload.error === 'unavailable' ? 'label.modelsEmpty' : 'error.models',
					});
				}
			} catch (error) {
				catalogPatch({ loading: false, error: 'error.models' });
			}
		}

		/** Memo behind `modelLabels`: one route index per catalog payload. */
		var labelMemo = { source: null, index: {} };

		/**
		 * Route key → the host's display name for that model.
		 *
		 * Prices and usage are keyed by route, so the model id stays the identity;
		 * this only decides what the reader sees. One index per catalog payload,
		 * reused until the host answers again.
		 * @param catalog - a catalog payload (`catalogSnapshot()`), or `null`.
		 * @returns the index; empty until a catalog arrives.
		 */
		function modelLabels(catalog) {
			var models = catalog !== null && catalog !== undefined && Array.isArray(catalog.models) ? catalog.models : null;
			if (models === null || labelMemo.source === models) return labelMemo.index;
			var index = {};
			for (var at = 0; at < models.length; at += 1) {
				var item = models[at];
				if (item === null || typeof item !== 'object') continue;
				if (typeof item.provider !== 'string' || typeof item.model !== 'string') continue;
				// A nameless model is reported as its own id; the fallback covers it.
				if (typeof item.label !== 'string' || item.label === '' || item.label === item.model) continue;
				var key = routeKeyOf(item.provider, item.model);
				// One route listed twice keeps the first name: usage of both rows is
				// aggregated under that one route anyway.
				if (index[key] !== undefined) continue;
				index[key] = item.label;
			}
			labelMemo = { source: models, index: index };
			return index;
		}

		/**
		 * What to call one model: the host's display name when the catalog knows the
		 * route, the model id otherwise — a provider that is not mounted right now, a
		 * session recorded before the catalog answered, or a route added by hand.
		 * @param provider - provider route.
		 * @param model - provider-owned model id.
		 * @returns the display text.
		 */
		function modelLabelOf(provider, model) {
			var id = typeof model === 'string' ? model : '';
			if (id === '') return '';
			var label = modelLabels(catalogStore.getSnapshot().value)[routeKeyOf(provider, id)];
			return typeof label === 'string' && label !== '' ? label : id;
		}

		/**
		 * One model as a hint: its display name, and the route behind it when the two
		 * differ — so a reader who sees `OpenAI: GPT-6 Luna` can still find the
		 * `openrouter-proxy / openai/gpt-6` row that price entries are keyed by.
		 * @param provider - provider route.
		 * @param model - provider-owned model id.
		 * @returns the hint text.
		 */
		function modelHintOf(provider, model) {
			var id = typeof model === 'string' ? model : '';
			var label = modelLabelOf(provider, id);
			if (id === '' || label === id) return label;
			var owner = typeof provider === 'string' && provider !== '' ? provider + ' / ' : '';
			return label + ' \u00b7 ' + owner + id;
		}

		/**
		 * Re-render the calling component when the model catalog arrives or refreshes,
		 * so a display name replaces an id the moment the host answers.
		 */
		function useModelCatalog() {
			React.useSyncExternalStore(catalogSubscribe, catalogSnapshot);
		}

		export {
			createSnapshotStore,
			patchRecord,
			trackerSubscribe,
			trackerSnapshot,
			trackerSet,
			pricesSubscribe,
			pricesSnapshot,
			pricesRecord,
			pricesPatch,
			emptyDoc,
			bootstrapPrices,
			requestJson,
			cachePrices,
			loadPrices,
			savePrices,
			snapsSubscribe,
			snapsSnapshot,
			snapsRecord,
			snapsPatch,
			loadSnapshot,
			settingsSubscribe,
			settingsSnapshot,
			setScope,
			bootstrapScope,
			catalogSubscribe,
			catalogSnapshot,
			catalogRecord,
			loadModels,
			modelLabels,
			modelLabelOf,
			modelHintOf,
			useModelCatalog,
		};
		//#endregion

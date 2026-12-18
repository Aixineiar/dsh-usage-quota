		//#region plugin
		return {
			inject: ['slots', 'locale'],
			/**
			 * Register dictionaries, styles and the three slot entries.
			 * @param ctx - client plugin context.
			 */
			apply(ctx) {
				var locale = ctx.get('locale');
				if (locale !== null && locale !== undefined && typeof locale.register === 'function') {
					try {
						locale.register(NS, { zh: TEXT.zh, en: TEXT.en });
						var bound = typeof locale.bind === 'function' ? locale.bind(NS) : null;
						setHostTranslate(typeof bound === 'function' ? bound : null);
					} catch (error) {
						setHostTranslate(null);
					}
				}
				bootstrapPrices();
				bootstrapScope();
				// The catalog names the models every surface shows; reading it once at
				// start means the sidebar hint already knows the display name and both
				// pages paint labels instead of ids.
				void loadModels(false);
				ctx.effect(installStyles, 'usage-quota: styles');
				var openPanel = function (panelId) {
					try {
						var layout = ctx.get('layout');
						if (layout !== null && layout !== undefined && typeof layout.selectPanel === 'function') layout.selectPanel(panelId);
					} catch (error) {
						// navigation is best effort; the panel stays where it is
					}
				};
				var refresh = function (sessionId) {
					try {
						var sessions = ctx.get('sessions');
						if (sessions !== null && sessions !== undefined && typeof sessions.refreshProjections === 'function') {
							void sessions.refreshProjections(sessionId);
						}
					} catch (error) {
						// a failed nudge only delays the next natural push
					}
				};
				/**
				 * Resolve the open session's model where the composer reads it.
				 *
				 * The session's durable `modelSelection` projection folds committed
				 * events only — `model/selection` when a model is picked, and
				 * `request/header` when a request is actually sent. A brand new
				 * session has neither, so its model is not in the log at all: it is
				 * the per-session model directory's `current`, which the model seat
				 * shows and which resolves to `recorded selection ?? deployment
				 * default`. Reading that same directory is what keeps the sidebar row
				 * and the seat on one number instead of inventing a second rule for
				 * the default model.
				 * @param sessionId - the open session, or `null` before one exists.
				 * @returns `{subscribe, snapshot, load}`, or `null` where the
				 * directory cannot answer (no model-selection plugin, an addressed
				 * subagent, or a session without a client scope yet) — the caller
				 * then stays on the projection.
				 */
				var routeSourceOf = function (sessionId) {
					if (typeof sessionId !== 'string' || sessionId === '') return null;
					try {
						var directories = ctx.get('modelDirectories');
						if (directories === null || directories === undefined || typeof directories.directoryFor !== 'function') return null;
						var directory = directories.directoryFor(sessionId);
						if (directory === null || directory === undefined) return null;
						var store = directory.store;
						if (store === null || store === undefined || typeof store.subscribe !== 'function' || typeof store.getSnapshot !== 'function') return null;
						return {
							subscribe: function (listener) {
								return store.subscribe(listener);
							},
							snapshot: function () {
								var state = store.getSnapshot();
								return state === null || state === undefined ? null : state.current;
							},
							load: function () {
								if (typeof directory.load !== 'function') return;
								void directory.load().catch(function () {
									// a catalog that never answers leaves the row on the projection
								});
							},
						};
					} catch (error) {
						// an unknown binding only costs the default-model fallback
						return null;
					}
				};
				var props = { openPanel: openPanel, refresh: refresh, routeSourceOf: routeSourceOf, t: t };
				ctx.slots.inject('sidebar.footer.action', function () {
					return ctx.slots.register({
						name: 'sidebar.footer.action',
						id: 'usage-quota',
						order: 26,
					}, function SidebarSlot(slotProps) {
						return h(Boundary, { fallback: h(SidebarFallback, props) }, h(SidebarAction, Object.assign({}, slotProps, props)));
					});
				});
				ctx.slots.inject('conversation.input.dock', function () {
					return ctx.slots.register({
						name: 'conversation.input.dock',
						id: 'usage-quota-tracker',
						order: 90,
					}, function TrackerSlot(slotProps) {
						return h(Boundary, { fallback: null }, h(Tracker, Object.assign({}, slotProps, props)));
					});
				});
				ctx.slots.inject('main', function () {
					var usage = ctx.slots.register({ name: 'main', key: 'usage-quota' }, function UsageSlot(slotProps) {
						return h(Boundary, { fallback: null }, h(UsagePage, Object.assign({}, slotProps, props)));
					});
					var pricesPage = ctx.slots.register({ name: 'main', key: 'usage-quota-prices' }, function PricesSlot(slotProps) {
						return h(Boundary, { fallback: null }, h(PricesPage, Object.assign({}, slotProps, props)));
					});
					return function () {
						try {
							usage();
						} catch (error) {
							// already released
						}
						try {
							pricesPage();
						} catch (error) {
							// already released
						}
					};
				});
			},
		};
		//#endregion

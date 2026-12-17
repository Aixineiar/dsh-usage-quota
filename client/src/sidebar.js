		//#region sidebar entry
		/**
		 * Sidebar footer row: icon, label, and the measured usage on the right.
		 * The measurement scope comes from the price page (`session` or `total`).
		 * @param props - `{wide, openPanel, t}`.
		 * @returns the row element.
		 */
		function SidebarAction(props) {
			var wide = props.wide !== false;
			var value = React.useSyncExternalStore(trackerSubscribe, trackerSnapshot);
			var doc = React.useSyncExternalStore(pricesSubscribe, pricesSnapshot);
			var view = React.useSyncExternalStore(settingsSubscribe, settingsSnapshot);
			var snapshot = React.useSyncExternalStore(snapsSubscribe, snapsSnapshot);
			// The hint names the model the way the composer does; this only redraws
			// the row when that name arrives.
			useModelCatalog();
			var scope = view.scope === 'total' ? 'total' : 'session';
			var openPanel = props.openPanel;
			var routeKey = value.hasModel ? routeKeyOf(value.provider, value.model) : null;
			// In total mode the row reads the corpus snapshot. Keep it warm from the
			// tracker's own changes — no timer, and the host memoizes the read.
			React.useEffect(function () {
				if (scope !== 'total') return;
				if (snapsRecord().value === null || Date.now() - snapsRecord().fetchedAt > 12000) void loadSnapshot(false);
			}, [scope, value.total, value.bandCount]);
			// Total mode answers one question: what *this* model has cost across
			// every session — never what the whole corpus cost. The model's row is
			// looked up by route key, so switching model moves the number.
			var corpus = React.useMemo(function () {
				if (scope !== 'total' || routeKey === null || snapshot === null || snapshot === undefined) return null;
				var derived = deriveUsage(snapshot, doc);
				var row = null;
				for (var index = 0; index < derived.models.length; index += 1) {
					if (derived.models[index].model.key === routeKey) {
						row = derived.models[index];
						break;
					}
				}
				return { row: row, exact: row === null || row.exact !== false };
			}, [scope, routeKey, snapshot, doc]);
			var sessionMoney = null;
			if (value.hasModel) {
				var rules = null;
				if (doc !== null && doc !== undefined) {
					var models = doc.models !== undefined && doc.models !== null ? doc.models : {};
					rules = models[routeKeyOf(value.provider, value.model)] || null;
				}
				var sessionCost = moneyOf(rules, value.buckets, value.bands === null || value.bands === undefined ? null : value.bands);
				if (sessionCost !== null) sessionMoney = sessionCost.value;
			}
			var money = null;
			var text = '—';
			var amount = 0;
			if (scope === 'total') {
				// No model selected means no per-model figure exists: say so instead of
				// falling back to the corpus total, which is a different number.
				if (routeKey === null) text = '—';
				else if (snapshot === null || snapshot === undefined) text = '…';
				else if (corpus === null || corpus.row === null) text = '—';
				else {
					amount = corpus.row.model.total || 0;
					money = corpus.row.money;
					text = money === null ? fmtTokens(amount) : fmtMoney(money);
				}
			} else if (value.hasModel) {
				amount = value.total;
				money = sessionMoney;
				text = money === null ? fmtTokens(amount) : fmtMoney(money);
			}
			var scopeLabel = scope === 'total' ? t('scope.total') : t('scope.session');
			var modelHint = value.hasModel ? modelHintOf(value.provider, value.model) : '';
			var tooltip;
			if (routeKey === null) {
				tooltip = t('sidebar.noModel');
			} else if (scope === 'total') {
				tooltip = modelHint + (value.title === null ? '' : ' · ' + value.title)
					+ ' · ' + t('scope.total')
					+ ' · ' + (corpus === null || corpus.row === null ? '—' : fmtTokens(amount) + ' ' + t('label.tokens'))
					+ (money === null ? '' : ' · ' + t('kpi.cost') + ' ' + fmtMoney(money))
					+ (corpus !== null && (corpus.exact !== true || snapshot.bandsDropped === true) ? ' · ' + t('warn.omitted') : '');
			} else if (value.hasModel) {
				tooltip = modelHint + (value.title === null ? '' : ' · ' + value.title)
					+ ' · ' + t('scope.session') + ' · ' + fmtTokens(amount) + ' ' + t('label.tokens')
					+ (money === null ? '' : ' · ' + t('kpi.cost') + ' ' + fmtMoney(money));
			} else {
				tooltip = t('sidebar.noModel');
			}
			var onClick = function () {
				if (typeof openPanel === 'function') openPanel('usage-quota');
			};
			var shown = text;
			var button = h('button', {
				type: 'button',
				className: 'uq-rowBtn uq-sideBtn',
				'aria-label': t('name') + ' ' + scopeLabel + ' ' + shown,
				onClick: onClick,
			},
				h('span', { className: 'uq-sideIcon' }, iconAt(IconGauge, wide ? 16 : 18)),
				wide ? h('span', { className: 'uq-sideLabel' }, t('name')) : null,
				wide ? h('span', { className: 'uq-sideValue', 'data-money': money === null ? '0' : '1' }, shown) : null);
			// The sidebar foot row belongs to the sidebar bundle. This entry fits
			// itself into that row — it takes its own share of the width and clips its
			// own label — and never edits the parent's inline style: an outside
			// writer would fight the host for the same property on every mount.
			return h('div', { className: wide ? 'uq-side' : 'uq-side uq-sideRail' }, tipped(button, tooltip));
		}

		/**
		 * Last-resort sidebar row used when a host primitive throws.
		 * @param props - `{openPanel}`.
		 * @returns the fallback row.
		 */
		function SidebarFallback(props) {
			return h('div', { className: 'uq-side' },
				h('button', {
					type: 'button',
					className: 'uq-rowBtn uq-sideBtn',
					onClick: function () {
						if (typeof props.openPanel === 'function') props.openPanel('usage-quota');
					},
				},
					h('span', { className: 'uq-sideLabel' }, t('name')),
					h('span', { className: 'uq-sideValue' }, '—')));
		}

		/**
		 * Session-scoped tracker: publishes the open session's route and usage.
		 * The route is the recorded selection when the session has one, and the
		 * model seat's own answer when it does not. Renders nothing.
		 * @param props - session slot props, plus the injected `routeSourceOf`.
		 * @returns `null`.
		 */
		function Tracker(props) {
			var useProjection = props.useProjection;
			var selection = typeof useProjection === 'function' ? useProjection('modelSelection') : undefined;
			var usage = typeof useProjection === 'function' ? useProjection(PROJECTION_KEY) : undefined;
			var sessionId = typeof props.sessionId === 'string' ? props.sessionId : null;
			// The projection answers "which model this session has recorded"; a brand
			// new session has recorded nothing, so its model comes from the same
			// per-session directory the composer's model seat renders. Both hooks run
			// on every render — the directory is optional, so its absence is a
			// null-safe view rather than a branch around a hook.
			var source = React.useMemo(function () {
				return typeof props.routeSourceOf === 'function' ? props.routeSourceOf(sessionId) : null;
			}, [sessionId]);
			var seatSubscribe = React.useMemo(function () {
				if (source === null) return function () { return function () {}; };
				return function (listener) { return source.subscribe(listener); };
			}, [source]);
			var seatSnapshot = React.useMemo(function () {
				if (source === null) return function () { return null; };
				return function () { return source.snapshot(); };
			}, [source]);
			var seatRoute = React.useSyncExternalStore(seatSubscribe, seatSnapshot);
			// One catalog read per session: the seat renders from the same entry, so
			// this shares its load instead of asking the host a second time.
			React.useEffect(function () {
				if (source !== null) source.load();
			}, [source]);
			var projected = selection !== null && selection !== undefined
				? (selection.next !== null && selection.next !== undefined ? selection.next : selection.lastUsed)
				: null;
			// A recorded route always wins: the directory's `current` is null until its
			// catalog arrives, and preferring it would blank a route already known.
			var route = projected === null || projected === undefined ? seatRoute : projected;
			var provider = route !== null && route !== undefined && typeof route.provider === 'string' ? route.provider : null;
			var model = route !== null && route !== undefined && typeof route.model === 'string' ? route.model : null;
			var title = usage !== null && usage !== undefined && typeof usage.title === 'string' ? usage.title : null;
			var entry = null;
			if (provider !== null && model !== null && usage !== null && usage !== undefined
				&& usage.models !== null && usage.models !== undefined) {
				var found = usage.models[routeKeyOf(provider, model)];
				if (found !== undefined && found !== null) entry = found;
			}
			var hasModel = provider !== null && model !== null;
			React.useEffect(function () {
				trackerSet({
					hasModel: hasModel,
					sessionId: sessionId,
					provider: provider,
					model: model,
					title: title,
					total: entry === null ? 0 : entry.total || 0,
					requests: entry === null ? 0 : entry.requests || 0,
					buckets: entry === null ? null : {
						uncachedInput: entry.uncachedInput || 0,
						output: entry.output || 0,
						cacheRead: entry.cacheRead || 0,
					},
					bands: entry === null ? null : entry.bands || null,
					bandCount: entry === null || entry.bands === null || entry.bands === undefined ? 0 : Object.keys(entry.bands).length,
				});
			}, [hasModel, sessionId, provider, model, title, entry]);
			// One bounded retry when the projection has not reached this session
			// yet (a plugin installed while the page was open), never a poll.
			React.useEffect(function () {
				if (usage !== undefined || typeof props.refresh !== 'function' || sessionId === null) return undefined;
				var timer = setTimeout(function () {
					try {
						props.refresh(sessionId);
					} catch (error) {
						// a failed nudge only delays the next natural push
					}
				}, 1200);
				return function () {
					clearTimeout(timer);
				};
			}, [usage === undefined, sessionId]);
			return null;
		}
		//#endregion


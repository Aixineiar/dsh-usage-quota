		//#region usage core
		// The money path over one snapshot and one price document: pure, shared by
		// the usage page and the sidebar, and importable by tests without a DOM.
		import { mergeBands, moneyOf, numericRates } from './pricing-core.js';

		/** Fallback palette when a caller does not pass the themed series list. */
		var DEFAULT_SERIES = [
			'var(--uq-series-0)', 'var(--uq-series-1)', 'var(--uq-series-2)', 'var(--uq-series-3)',
			'var(--uq-series-4)', 'var(--uq-series-5)', 'var(--uq-series-6)', 'var(--uq-series-7)',
		];

		/**
		 * Aggregate per-model bands and per-session cost out of the snapshot. This
		 * is the page's only money path: the sidebar total, the model table, the
		 * session table and the provider card all read what it computed.
		 *
		 * Mixed histories are priced honestly: bands cover the sessions that have
		 * hour detail, every remaining token (old sessions without bands, or bands
		 * dropped by the host's payload cap) is priced at the model's first priced
		 * period and marks the model and the warning as an estimate.
		 * @param snapshot - corpus snapshot.
		 * @param doc - price document.
		 * @param series - optional palette; defaults to the bundled series colours.
		 * @returns derived view data.
		 */
		function deriveUsage(snapshot, doc, series) {
			var palette = Array.isArray(series) && series.length > 0 ? series : DEFAULT_SERIES;
			var source = snapshot !== null && typeof snapshot === 'object' ? snapshot : {};
			var models = Array.isArray(source.models) ? source.models : [];
			var sessions = Array.isArray(source.sessions) ? source.sessions : [];
			var priceModels = doc !== null && doc !== undefined && doc.models !== null && doc.models !== undefined ? doc.models : {};
			var bands = {};
			var results = [];
			var colors = {};
			var bandsOmitted = false;
			sessions.forEach(function (session) {
				if (session === null || typeof session !== 'object') return;
				if (session.bandsOmitted === true) bandsOmitted = true;
				var sessionModels = Array.isArray(session.models) ? session.models : [];
				sessionModels.forEach(function (model) {
					if (model === null || typeof model !== 'object') return;
					if (model.bands !== null && model.bands !== undefined) {
						var target = bands[model.key];
						if (target === undefined) target = bands[model.key] = {};
						mergeBands(target, model.bands);
					}
				});
			});
			var money = 0;
			var priced = 0;
			var fallbackModel = false;
			models.forEach(function (model) {
				if (model === null || typeof model !== 'object') return;
				var rules = priceModels[model.key] || null;
				var modelBands = bands[model.key] || {};
				var modelCost = moneyOf(rules, model, modelBands);
				if (modelCost !== null) {
					priced += 1;
					money += modelCost.value;
					if (!modelCost.exact) fallbackModel = true;
				}
				results.push({
					model: model,
					rules: rules,
					bands: modelBands,
					money: modelCost === null ? null : modelCost.value,
					// Whether this one model's figure came from hour bands alone or
					// also from a flat fallback rate: the warning is per model.
					exact: modelCost === null || modelCost.exact,
					// One colour per model, resolved here so the composition bar, the
					// daily chart and every share track paint the same model the same
					// way. The palette is assigned by position in `snapshot.models`,
					// which is the order all three surfaces already read.
					color: palette[results.length % palette.length],
				});
			});
			results.forEach(function (row) {
				colors[row.model.key] = row.color;
			});
			var fallbackSession = false;
			var sessionRows = sessions.map(function (session) {
				var sessionMoney = null;
				var complete = true;
				var allExact = true;
				var cost = 0;
				var sessionModels = session !== null && typeof session === 'object' && Array.isArray(session.models) ? session.models : [];
				sessionModels.forEach(function (model) {
					if (model === null || typeof model !== 'object') return;
					var modelCost = moneyOf(priceModels[model.key] || null, model);
					if (modelCost === null) {
						complete = false;
						return;
					}
					cost += modelCost.value;
					if (!modelCost.exact) allExact = false;
				});
				if (complete) sessionMoney = cost;
				if (complete && !allExact) fallbackSession = true;
				return { session: session, money: sessionMoney, exact: complete && allExact };
			});
			return {
				models: results,
				sessions: sessionRows,
				money: money,
				priced: priced,
				// `exact` is false whenever any priced model or priced session needed
				// the flat fallback or the host flagged omitted hour bands.
				partialMoney: fallbackModel || fallbackSession || bandsOmitted || source.bandsDropped === true,
				bands: bands,
				// Model key → series colour, for the session rows: a session draws its
				// own models inside one track, so it must ask what each key is painted.
				colors: colors,
			};
		}

		/**
		 * Price-page estimate for one model entry over the whole snapshot. Missing
		 * hour detail is priced with the same fallback as `deriveUsage`, so a
		 * model without bands shows an estimate instead of a dash and a mixed
		 * model's estimate agrees with its usage row.
		 * @param snapshot - corpus snapshot.
		 * @param key - route key.
		 * @param entry - draft or saved price entry (string or numeric rates).
		 * @returns `{value, exact}`, or `null` when the entry carries no price.
		 */
		function estimateModel(snapshot, key, entry) {
			if (entry === null || entry === undefined || snapshot === null || snapshot === undefined) return null;
			var periods = Array.isArray(entry.periods) ? entry.periods : [];
			var numeric = {
				periods: periods.map(function (period) {
					var rates = numericRates(period);
					var copy = {};
					for (var name in period) {
						if (Object.prototype.hasOwnProperty.call(period, name)) copy[name] = period[name];
					}
					copy.input = rates.input;
					copy.output = rates.output;
					copy.cacheRead = rates.cacheRead;
					return copy;
				}),
			};
			var aggregated = {};
			var totals = { uncachedInput: 0, output: 0, cacheRead: 0 };
			var sessions = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
			sessions.forEach(function (session) {
				if (session === null || typeof session !== 'object' || !Array.isArray(session.models)) return;
				session.models.forEach(function (model) {
					if (model === null || typeof model !== 'object' || model.key !== key) return;
					totals.uncachedInput += Number(model.uncachedInput) || 0;
					totals.output += Number(model.output) || 0;
					totals.cacheRead += Number(model.cacheRead) || 0;
					if (model.bands !== null && model.bands !== undefined) mergeBands(aggregated, model.bands);
				});
			});
			return moneyOf(numeric, totals, aggregated);
		}

		export { deriveUsage, estimateModel, DEFAULT_SERIES };
		//#endregion

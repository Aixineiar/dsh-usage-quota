		//#region pricing draft
		// Draft editing helpers for the price page. The pure pricing rules live
		// in pricing-core.js; this region turns stored documents into editable
		// text drafts and back into the numeric payload the host accepts.
		import { WEEK_ORDER, DAY_KEYS } from './constants.js';
		import { t } from './text.js';
		import { PRICES_VERSION, PRICES_UNIT, DEFAULT_CURRENCY, normalizeCurrency } from '../../lib/shared.js';
		import { rateText, numericRates } from './pricing-core.js';

		/** Draft period ids stay unique while several are created in one click. */
		var draftPeriodSeq = 0;

		/**
		 * Build one detached draft period.
		 * @param kind - id prefix naming the template slot.
		 * @param label - display label.
		 * @param days - weekday list; empty means every day.
		 * @param allDay - whether the window covers the whole day.
		 * @param start - `HH:MM` for a timed window.
		 * @param end - `HH:MM` for a timed window.
		 * @param rates - source rates; a missing record means zero.
		 * @returns the draft period.
		 */
		function draftPeriod(kind, label, days, allDay, start, end, rates) {
			draftPeriodSeq += 1;
			return {
				id: kind + '-' + draftPeriodSeq.toString(36),
				label: label,
				days: days.slice(),
				allDay: allDay,
				start: start,
				end: end,
				input: rateText(rates, 'input'),
				output: rateText(rates, 'output'),
				cacheRead: rateText(rates, 'cacheRead'),
			};
		}

		/**
		 * One caption for a draft period: which weekdays it covers and its hours.
		 * The coverage grid colours cells by period, so this is the key to them.
		 * @param period - draft period.
		 * @returns the caption text.
		 */
		function periodRangeText(period) {
			var days = Array.isArray(period.days) ? period.days.slice() : [];
			days.sort(function (left, right) {
				return WEEK_ORDER.indexOf(left) - WEEK_ORDER.indexOf(right);
			});
			var dayText = days.length === 0 || days.length === 7
				? t('label.allDays')
				: days.map(function (weekday) {
					return t('day.' + DAY_KEYS[weekday]);
				}).join('');
			if (period.allDay === true) return dayText + ' · ' + t('label.allDay');
			return dayText + ' · ' + (period.start || '00:00') + '–' + (period.end || '24:00');
		}

		/**
		 * @param value - stored model entry.
		 * @returns a detached copy for editing. Periods are the only rates: a
		 * stored legacy `default` is folded into an all-day period only when the
		 * entry has no periods, and the saved payload always writes `default` as
		 * zero (the field remains for schema compatibility only).
		 */
		function cloneEntry(value) {
			var source = value !== null && typeof value === 'object' ? value : {};
			var fallback = source.default !== null && typeof source.default === 'object' ? source.default : {};
			var periods = Array.isArray(source.periods) ? source.periods : [];
			var drafts = periods.map(function (period, index) {
				return {
					id: typeof period.id === 'string' && period.id !== '' ? period.id : 'p' + (index + 1),
					label: typeof period.label === 'string' ? period.label : '',
					days: Array.isArray(period.days) ? period.days.slice() : [],
					allDay: period.allDay === true,
					start: typeof period.start === 'string' ? period.start : '09:00',
					end: typeof period.end === 'string' ? period.end : '18:00',
					input: rateText(period, 'input'),
					output: rateText(period, 'output'),
					cacheRead: rateText(period, 'cacheRead'),
				};
			});
			if (drafts.length === 0) {
				drafts.push(draftPeriod('allday', t('label.allDay'), [], true, '00:00', '24:00', fallback));
			}
			return {
				default: { input: '0', output: '0', cacheRead: '0' },
				periods: drafts,
			};
		}

		/**
		 * Currency a document declares, normalized to one this build supports.
		 * @param doc - stored or draft document.
		 * @returns the currency code, never empty.
		 */
		function codeOf(doc) {
			var declared = normalizeCurrency(doc === null || doc === undefined ? '' : doc.currency);
			return declared === '' ? DEFAULT_CURRENCY : declared;
		}

		/** @param doc - stored document. @returns a detached draft document. */
		function cloneDraft(doc) {
			var models = doc !== null && typeof doc === 'object' && doc.models !== null && typeof doc.models === 'object'
				? doc.models
				: {};
			var draft = { version: PRICES_VERSION, currency: codeOf(doc), unit: PRICES_UNIT, models: {} };
			for (var key in models) {
				if (!Object.prototype.hasOwnProperty.call(models, key)) continue;
				draft.models[key] = cloneEntry(models[key]);
			}
			return draft;
		}

		/**
		 * @param doc - draft document.
		 * @returns a payload the host validator accepts. `default` is always zero;
		 * only `periods` carry rates.
		 */
		function draftPayload(doc) {
			var models = {};
			for (var key in doc.models) {
				if (!Object.prototype.hasOwnProperty.call(doc.models, key)) continue;
				var entry = doc.models[key];
				models[key] = {
					default: numericRates(entry.default),
					periods: (Array.isArray(entry.periods) ? entry.periods : []).map(function (period) {
						return {
							id: period.id,
							label: period.label,
							days: Array.isArray(period.days) ? period.days.slice() : [],
							allDay: period.allDay === true,
							start: period.start,
							end: period.end,
							...numericRates(period),
						};
					}),
				};
			}
			return { version: PRICES_VERSION, currency: codeOf(doc), unit: PRICES_UNIT, models: models };
		}

		/**
		 * Localized labels of the price page's manual add-model inputs: the
		 * placeholder and the screen-reader name for provider and model.
		 * @returns `{provider, model}` text in the active language.
		 */
		function manualModelLabels() {
			return { provider: t('label.provider'), model: t('label.model') };
		}

		export {
			draftPeriod,
			periodRangeText,
			cloneEntry,
			codeOf,
			cloneDraft,
			draftPayload,
			manualModelLabels,
		};
		//#endregion

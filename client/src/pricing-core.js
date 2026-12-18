		//#region pricing core
		// Pure pricing rules shared by the usage page, the sidebar, the price page
		// and the tests. Nothing here reads the DOM, text dictionary or clock: a
		// model entry's `periods` are the only source of rates. Hours no period
		// covers cost nothing; a legacy `default` field is ignored (the host's
		// normalizeDocument zeroes it when it saves).
		import { ZERO_RATE, RATE_KEYS } from './constants.js';
		import { parseClock, periodCovers, findOverlap } from '../../lib/schedule.js';

		/**
		 * Positive numeric value of one rate field; anything else means zero.
		 * Draft entries store rates as text, stored entries as numbers.
		 * @param rate - rate-like record.
		 * @param field - `input`, `output` or `cacheRead`.
		 * @returns the non-negative finite number.
		 */
		function rateNumber(rate, field) {
			var raw = rate === null || rate === undefined ? undefined : rate[field];
			var number = typeof raw === 'number' ? raw : Number(raw);
			return Number.isFinite(number) && number > 0 ? number : 0;
		}

		/**
		 * Rate of one hour-of-week slot. An uncovered slot is free even when the
		 * document still carries a legacy non-zero `default`: periods are the only
		 * rates that bill.
		 * @param rules - model price entry.
		 * @param weekday - 0 = Sunday.
		 * @param hour - 0-23.
		 * @returns the matching period, or `ZERO_RATE` when none covers the slot.
		 */
		function rateFor(rules, weekday, hour) {
			if (rules === null || typeof rules !== 'object') return ZERO_RATE;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				if (periodCovers(periods[index], weekday, hour)) return periods[index];
			}
			return ZERO_RATE;
		}

		/**
		 * Flat rate standing in for a record that carries no hour bands: the first
		 * priced period (one with a positive rate), else the first declared period,
		 * else zero. A legacy `default` is never a fallback.
		 * @param rules - model price entry.
		 * @returns a rate record or `ZERO_RATE`, never `null`.
		 */
		function totalsRate(rules) {
			if (rules === null || typeof rules !== 'object') return ZERO_RATE;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				var period = periods[index];
				if (period === null || typeof period !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(period, RATE_KEYS[field]) > 0) return period;
				}
			}
			for (var first = 0; first < periods.length; first += 1) {
				if (periods[first] !== null && typeof periods[first] === 'object') return periods[first];
			}
			return ZERO_RATE;
		}

		/**
		 * Whether a model entry carries any non-zero rate in its periods. The
		 * legacy `default` field does not make a model priced.
		 * @param rules - model price entry.
		 * @returns whether any period rate is non-zero.
		 */
		function hasPrice(rules) {
			if (rules === null || typeof rules !== 'object') return false;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				var period = periods[index];
				if (period === null || typeof period !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(period, RATE_KEYS[field]) > 0) return true;
				}
			}
			return false;
		}

		/**
		 * Cost of one bucket set under one flat rate.
		 * @param buckets - `{uncachedInput, output, cacheRead}`.
		 * @param rate - rate record.
		 * @returns the amount.
		 */
		function costOfTotals(buckets, rate) {
			if (buckets === null || typeof buckets !== 'object') return 0;
			var total = 0;
			total += (buckets.uncachedInput || 0) * rateNumber(rate, 'input');
			total += (buckets.output || 0) * rateNumber(rate, 'output');
			total += (buckets.cacheRead || 0) * rateNumber(rate, 'cacheRead');
			return total / 1e6;
		}

		/**
		 * Per-entry cache of the 168 hourly slot prices derived from one price
		 * entry. Entries are immutable snapshots: a new document (or a new periods
		 * array) produces a new entry and therefore a fresh cache line.
		 */
		var slotRateCache = typeof WeakMap === 'function' ? new WeakMap() : null;
		/** @type {{builds: number, hits: number}} cache counters for regression tests. */
		var slotRateStats = { builds: 0, hits: 0 };

		/**
		 * Precompute one entry's rate for each of the 168 hour-of-week slots. This
		 * is the only place `periodCovers` runs for cost paths; pricing a band map
		 * is then three multiplications per band.
		 * @param rules - model price entry.
		 * @returns the 168 slot rates, or `null` for a non-object entry.
		 */
		function slotRatesFor(rules) {
			if (rules === null || typeof rules !== 'object') return null;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			if (slotRateCache !== null) {
				var cached = slotRateCache.get(rules);
				if (cached !== undefined && cached.periods === periods) {
					slotRateStats.hits += 1;
					return cached.slots;
				}
			}
			var slots = new Array(168);
			for (var slot = 0; slot < 168; slot += 1) {
				var weekday = Math.floor(slot / 24);
				var hour = slot % 24;
				var matched = rateFor(rules, weekday, hour);
				if (matched === ZERO_RATE) {
					slots[slot] = ZERO_RATE;
				} else {
					var input = rateNumber(matched, 'input');
					var output = rateNumber(matched, 'output');
					var cacheRead = rateNumber(matched, 'cacheRead');
					slots[slot] = input === 0 && output === 0 && cacheRead === 0
						? ZERO_RATE
						: { input: input, output: output, cacheRead: cacheRead };
				}
			}
			slotRateStats.builds += 1;
			if (slotRateCache !== null) slotRateCache.set(rules, { periods: periods, slots: slots });
			return slots;
		}

		/**
		 * Cost and token coverage of one hour-band map under one price entry.
		 * @param bands - `{ slot: [u,o,r,w] }`.
		 * @param rules - model price entry.
		 * @returns `{value, uncachedInput, output, cacheRead, entries}`.
		 */
		function bandSummary(bands, rules) {
			var summary = { value: 0, uncachedInput: 0, output: 0, cacheRead: 0, entries: 0 };
			if (bands === null || typeof bands !== 'object') return summary;
			var slots = slotRatesFor(rules);
			if (slots === null) return summary;
			var total = 0;
			for (var slot in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, slot)) continue;
				var value = bands[slot];
				if (!Array.isArray(value) || value.length !== 4) continue;
				var index = Number(slot);
				if (!Number.isInteger(index) || index < 0 || index > 167) continue;
				var rate = slots[index];
				var uncachedInput = Number(value[0]) || 0;
				var output = Number(value[1]) || 0;
				var cacheRead = Number(value[2]) || 0;
				total += uncachedInput * rate.input + output * rate.output + cacheRead * rate.cacheRead;
				summary.uncachedInput += uncachedInput;
				summary.output += output;
				summary.cacheRead += cacheRead;
				summary.entries += 1;
			}
			summary.value = total / 1e6;
			return summary;
		}

		/**
		 * Cost of an hour-of-week band map under one schedule.
		 * @param bands - `{ slot: [u,o,r,w] }`.
		 * @param rules - model price entry.
		 * @returns the amount.
		 */
		function costOfBands(bands, rules) {
			return bandSummary(bands, rules).value;
		}

		/**
		 * Money for one model record under one price entry.
		 *
		 * The bands only carry the tokens of records that had hour detail. Any
		 * part of the record's totals the bands do not cover — an old session with
		 * no bands, or a session whose bands were dropped by the payload cap — is
		 * priced from the first priced period instead, and the result is marked
		 * `exact:false` so callers warn that the figure is an estimate.
		 * @param rules - the model's price entry, or `null`.
		 * @param record - bucket totals (`uncachedInput`/`output`/`cacheRead`).
		 * @param bands - optional hour-of-week bands; omitted means "use the record's".
		 * @returns `null` when the model is unpriced, else `{value, exact}`.
		 */
		function moneyOf(rules, record, bands) {
			if (rules === null || rules === undefined || !hasPrice(rules)) return null;
			var source = record !== null && typeof record === 'object' ? record : {};
			var map = bands !== undefined
				? bands
				: (source.bands !== null && typeof source.bands === 'object' ? source.bands : null);
			var covered = bandSummary(map, rules);
			var missingInput = Math.max(0, (Number(source.uncachedInput) || 0) - covered.uncachedInput);
			var missingOutput = Math.max(0, (Number(source.output) || 0) - covered.output);
			var missingCache = Math.max(0, (Number(source.cacheRead) || 0) - covered.cacheRead);
			var value = covered.value;
			var fallback = missingInput > 0 || missingOutput > 0 || missingCache > 0;
			if (fallback) {
				var rate = totalsRate(rules);
				value += costOfTotals({ uncachedInput: missingInput, output: missingOutput, cacheRead: missingCache }, rate);
			}
			return { value: value, exact: covered.entries > 0 && !fallback };
		}

		/**
		 * Sum a list of band maps into one.
		 * @param target - accumulator map.
		 * @param bands - source map.
		 */
		function mergeBands(target, bands) {
			if (bands === null || typeof bands !== 'object') return;
			for (var slot in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, slot)) continue;
				var value = bands[slot];
				if (!Array.isArray(value) || value.length !== 4) continue;
				var current = target[slot] || [0, 0, 0, 0];
				target[slot] = [
					current[0] + value[0],
					current[1] + value[1],
					current[2] + value[2],
					current[3] + value[3],
				];
			}
		}

		/**
		 * Validate one draft document before it is sent.
		 * @param doc - draft document with string rates.
		 * @returns `{ok:true}` or `{ok:false, error, key, index}`.
		 */
		function validateDraft(doc) {
			var models = doc !== null && typeof doc === 'object' && doc.models !== null && typeof doc.models === 'object'
				? doc.models
				: {};
			for (var key in models) {
				if (!Object.prototype.hasOwnProperty.call(models, key)) continue;
				var entry = models[key];
				var periods = entry !== null && typeof entry === 'object' && Array.isArray(entry.periods) ? entry.periods : [];
				for (var index = 0; index < periods.length; index += 1) {
					var period = periods[index];
					if (period === null || typeof period !== 'object') continue;
					if (period.allDay === true) continue;
					var start = parseClock(period.start);
					var end = parseClock(period.end);
					if (start === null || end === null) return { ok: false, error: 'error.time', key: key, index: index };
					if (start === end) return { ok: false, error: 'error.emptyWindow', key: key, index: index };
				}
				var overlap = findOverlap(periods);
				if (overlap !== null) return { ok: false, error: 'error.overlap', key: key, index: overlap[0] };
			}
			return { ok: true };
		}

		/**
		 * @param days - draft weekday list.
		 * @param expected - weekday list of a template.
		 * @returns whether the two list the same days.
		 */
		function sameDays(days, expected) {
			var left = Array.isArray(days) ? days.slice().sort() : [];
			var right = expected.slice().sort();
			if (left.length !== right.length) return false;
			for (var index = 0; index < left.length; index += 1) {
				if (left[index] !== right[index]) return false;
			}
			return true;
		}

		/**
		 * Which template the draft's periods currently match.
		 * `allday` — one all-day period; `weekday` — all-day workdays + weekend;
		 * `peak` — workday 09:00-18:00 + off-peak 18:00-09:00; anything else `null`.
		 * @param periods - draft periods.
		 * @returns `'allday'`, `'weekday'`, `'peak'`, or `null` for a custom set.
		 */
		function modeOf(periods) {
			if (!Array.isArray(periods) || periods.length === 0) return null;
			if (periods.length === 1) {
				return periods[0] !== null && typeof periods[0] === 'object'
					&& periods[0].allDay === true && sameDays(periods[0].days, []) ? 'allday' : null;
			}
			var timed = function (period, days, start, end) {
				return period !== null && typeof period === 'object' && period.allDay !== true && sameDays(period.days, days)
					&& String(period.start) === start && String(period.end) === end;
			};
			if (periods.length === 2) {
				if (periods[0] !== null && typeof periods[0] === 'object' && periods[1] !== null && typeof periods[1] === 'object'
					&& periods[0].allDay === true && periods[1].allDay === true) {
					return sameDays(periods[0].days, [1, 2, 3, 4, 5]) && sameDays(periods[1].days, [0, 6]) ? 'weekday' : null;
				}
				return timed(periods[0], [1, 2, 3, 4, 5], '09:00', '18:00') && timed(periods[1], [], '18:00', '09:00')
					? 'peak'
					: null;
			}
			return null;
		}

		/**
		 * Text one rate field shows in its box. Zero is an empty box with a grey
		 * `0` placeholder, so a rate can be typed straight in instead of deleting
		 * a pre-filled zero first; an empty box still means zero everywhere else
		 * (`rateNumber('')` is 0), so the stored document is unchanged.
		 * @param value - draft rate record.
		 * @param field - rate field name.
		 * @returns the text for the input.
		 */
		function rateText(value, field) {
			var number = rateNumber(value, field);
			return number > 0 ? String(number) : '';
		}

		/**
		 * Numeric copy of one rate-like record, with invalid/negative values as 0.
		 * @param value - draft or stored rate record.
		 * @returns `{input, output, cacheRead}` numbers.
		 */
		function numericRates(value) {
			var source = value !== null && typeof value === 'object' ? value : {};
			return {
				input: rateNumber(source, 'input'),
				output: rateNumber(source, 'output'),
				cacheRead: rateNumber(source, 'cacheRead'),
			};
		}

		/**
		 * Whether one draft entry carries any positive rate in its periods.
		 * @param entry - draft model entry, or `undefined`.
		 * @returns whether clearing it would drop a price.
		 */
		function draftEntryHasPrice(entry) {
			if (entry === null || typeof entry !== 'object') return false;
			if (hasPrice(entry)) return true;
			var periods = Array.isArray(entry.periods) ? entry.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				var period = periods[index];
				if (period === null || typeof period !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(period, RATE_KEYS[field]) > 0) return true;
				}
			}
			return false;
		}

		/**
		 * Whether deleting a price row must ask first: a drafted price or an
		 * already saved price would otherwise disappear without confirmation.
		 * @param draftEntry - the row's draft entry, if any.
		 * @param savedEntry - the row's saved entry, if any.
		 * @returns whether a confirmation is required.
		 */
		function shouldConfirmRemove(draftEntry, savedEntry) {
			if (draftEntryHasPrice(draftEntry)) return true;
			return savedEntry !== null && savedEntry !== undefined && typeof savedEntry === 'object' && hasPrice(savedEntry) === true;
		}

		/**
		 * Whether the save button may be pressed: the real document must have been
		 * read, no save or reload may be in flight, and the draft must differ.
		 * @param record - the prices store record.
		 * @param dirty - whether the draft differs from the saved document.
		 * @returns whether saving is allowed.
		 */
		function canSavePrices(record, dirty) {
			if (record === null || record === undefined || typeof record !== 'object') return false;
			return record.loaded === true && record.status !== 'saving' && record.status !== 'loading' && dirty === true;
		}

		/** @returns slot-rate cache counters (a copy) for regression tests. */
		function pricingCacheStats() {
			return { builds: slotRateStats.builds, hits: slotRateStats.hits };
		}

		export {
			rateNumber,
			rateFor,
			totalsRate,
			hasPrice,
			costOfTotals,
			slotRatesFor,
			costOfBands,
			moneyOf,
			mergeBands,
			validateDraft,
			sameDays,
			modeOf,
			rateText,
			numericRates,
			draftEntryHasPrice,
			shouldConfirmRemove,
			canSavePrices,
			pricingCacheStats,
		};
		//#endregion

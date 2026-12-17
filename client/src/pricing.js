		//#region pricing model
		// `parseClock`, `headInterval`, `tailInterval`, `periodCovers` and
		// `findOverlap` come from the inlined `lib/schedule.js` block: the editor
		// and the host validator run the same code, so a preview can no longer
		// disagree with what the host accepts.

		/**
		 * Rate that applies to one hour-of-week slot.
		 * @param rules - model price entry.
		 * @param weekday - 0 = Sunday.
		 * @param hour - 0-23.
		 * @returns the matching period or the fallback rate object.
		 */
		function rateFor(rules, weekday, hour) {
			if (rules === null || typeof rules !== 'object') return ZERO_RATE;
			var periods = Array.isArray(rules.periods) ? rules.periods : [];
			for (var index = 0; index < periods.length; index += 1) {
				if (periodCovers(periods[index], weekday, hour)) return periods[index];
			}
			return rules.default !== null && typeof rules.default === 'object' ? rules.default : ZERO_RATE;
		}

		/**
		 * Rate that stands in for one model when a record carries no hour detail.
		 * Documents have no fallback rate any more, so the first priced period —
		 * the schedule's headline rate — is the closest honest stand-in.
		 * @param rules - model price entry.
		 * @returns a rate record, never `null`.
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
			if (periods.length > 0) return periods[0];
			return rules.default !== null && typeof rules.default === 'object' ? rules.default : ZERO_RATE;
		}

		/**
		 * Does a model entry carry any non-zero rate?
		 * @param rules - model price entry.
		 * @returns whether any rate is non-zero.
		 */
		function hasPrice(rules) {
			if (rules === null || typeof rules !== 'object') return false;
			var rates = [rules.default].concat(Array.isArray(rules.periods) ? rules.periods : []);
			for (var index = 0; index < rates.length; index += 1) {
				var rate = rates[index];
				if (rate === null || typeof rate !== 'object') continue;
				for (var field = 0; field < RATE_KEYS.length; field += 1) {
					if (rateNumber(rate, RATE_KEYS[field]) > 0) return true;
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
		 * Cost of an hour-of-week band map under one schedule.
		 * @param bands - `{ slot: [u,o,r,w] }`.
		 * @param rules - model price entry.
		 * @returns the amount.
		 */
		function costOfBands(bands, rules) {
			if (bands === null || typeof bands !== 'object') return 0;
			var total = 0;
			for (var slot in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, slot)) continue;
				var value = bands[slot];
				if (!Array.isArray(value) || value.length !== 4) continue;
				var index = Number(slot);
				if (!Number.isInteger(index) || index < 0 || index > 167) continue;
				var rate = rateFor(rules, Math.floor(index / 24), index % 24);
				total += value[0] * rateNumber(rate, 'input');
				total += value[1] * rateNumber(rate, 'output');
				total += value[2] * rateNumber(rate, 'cacheRead');
			}
			return total / 1e6;
		}

		/**
		 * Money for one model record under one price entry — the single place the
		 * page decides between "priced hour by hour" and "priced from the headline
		 * rate because the record carries no hour detail".
		 * @param rules - the model's price entry, or `null`.
		 * @param record - the record's bucket totals (`uncachedInput`/`output`/`cacheRead`).
		 * @param bands - optional hour-of-week bands; omitted means "use the record".
		 * @returns `null` when the model is unpriced, else `{value, exact}`.
		 */
		function moneyOf(rules, record, bands) {
			if (rules === null || rules === undefined || !hasPrice(rules)) return null;
			var map = bands !== undefined ? bands : (record === null || record === undefined ? null : record.bands);
			if (map !== null && typeof map === 'object' && Object.keys(map).length > 0) {
				return { value: costOfBands(map, rules), exact: true };
			}
			return { value: costOfTotals(record || {}, totalsRate(rules)), exact: false };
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
				var periods = Array.isArray(entry.periods) ? entry.periods : [];
				for (var index = 0; index < periods.length; index += 1) {
					var period = periods[index];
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

		/** Draft period ids stay unique while three are created in one click. */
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
		 * @param periods - draft periods.
		 * @returns `'allday'`, `'weekday'`, `'peak'`, or `null` for a custom set.
		 */
		function modeOf(periods) {
			if (!Array.isArray(periods) || periods.length === 0) return null;
			if (periods.length === 1) {
				return periods[0].allDay === true && sameDays(periods[0].days, []) ? 'allday' : null;
			}
			var timed = function (period, days, start, end) {
				return period.allDay !== true && sameDays(period.days, days)
					&& String(period.start) === start && String(period.end) === end;
			};
			if (periods.length === 2) {
				if (periods[0].allDay === true && periods[1].allDay === true) {
					return sameDays(periods[0].days, [1, 2, 3, 4, 5]) && sameDays(periods[1].days, [0, 6]) ? 'weekday' : null;
				}
				return timed(periods[0], [1, 2, 3, 4, 5], '09:00', '18:00') && timed(periods[1], [], '18:00', '09:00')
					? 'peak'
					: null;
			}
			return null;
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
		 * @returns a detached copy for editing. Prices live only in periods, so a
		 * stored fallback rate is folded into one all-day period and the fallback
		 * stays zero — the document keeps the field only for schema compatibility.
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

		/** @param value - draft rate record. @returns a numeric rate record. */
		function numericRates(value) {
			var source = value !== null && typeof value === 'object' ? value : {};
			return {
				input: rateNumber(source, 'input'),
				output: rateNumber(source, 'output'),
				cacheRead: rateNumber(source, 'cacheRead'),
			};
		}

		/** @param doc - draft document. @returns a payload the host validator accepts. */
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
		//#endregion


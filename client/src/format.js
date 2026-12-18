		//#region formatting
		import { MONTH_SHORT } from './constants.js';
		import { t, languageFamily } from './text.js';
		import { DEFAULT_CURRENCY, normalizeCurrency, currencySymbol } from '../../lib/shared.js';
		import { pad2, zoneDayKey } from '../../lib/schedule.js';

		/**
		 * The currency every money string is printed in, mirroring the price
		 * document's `currency` field. The document is the single source: changing
		 * it there changes the symbol here, and a save never rewrites it back.
		 */
		var activeCurrency = DEFAULT_CURRENCY;

		/**
		 * Remember the currency of the price document the page is showing.
		 * @param value - the document's `currency` field.
		 */
		function setActiveCurrency(value) {
			var code = normalizeCurrency(value);
			activeCurrency = code === '' ? DEFAULT_CURRENCY : code;
		}

		/**
		 * Format a token count compactly.
		 * @param value - token count.
		 * @returns the display text.
		 */
		function fmtTokens(value) {
			var number = typeof value === 'number' && Number.isFinite(value) ? value : 0;
			if (number >= 1e9) return (number / 1e9).toFixed(2) + 'B';
			if (number >= 1e6) return (number / 1e6).toFixed(2) + 'M';
			if (number >= 1e4) return (number / 1e3).toFixed(1) + 'k';
			if (number >= 1e3) return (number / 1e3).toFixed(2) + 'k';
			return String(Math.round(number));
		}

		/**
		 * The four token classes of one record as a plain-text line. Total usage
		 * includes cache writes, but only uncached input, output and cache read
		 * carry a price, so cache write is shown as a counted-only class.
		 * @param record - one token total record.
		 * @returns the display text.
		 */
		function bucketText(record) {
			var source = record === null || record === undefined ? {} : record;
			return [
				t('kpi.uncached') + ' ' + fmtTokens(source.uncachedInput || 0),
				t('kpi.output') + ' ' + fmtTokens(source.output || 0),
				t('th.rate.cacheRead') + ' ' + fmtTokens(source.cacheRead || 0),
				t('kpi.cacheWrite') + ' ' + fmtTokens(source.cacheWrite || 0),
			].join(' · ');
		}

		/**
		 * Format a money amount in the document's currency.
		 * @param value - amount in the document currency.
		 * @returns the display text.
		 */
		function fmtMoney(value) {
			var number = typeof value === 'number' && Number.isFinite(value) ? value : 0;
			var symbol = currencySymbol(activeCurrency);
			if (number === 0) return symbol + '0';
			if (Math.abs(number) < 0.01) return symbol + number.toFixed(4);
			if (Math.abs(number) < 1) return symbol + number.toFixed(3);
			if (Math.abs(number) < 1000) return symbol + number.toFixed(2);
			return symbol + number.toLocaleString(undefined, { maximumFractionDigits: 2 });
		}

		/** @param value - ratio in `[0,1]`. @returns a rounded percentage text. */
		function fmtPercent(value) {
			var number = typeof value === 'number' && Number.isFinite(value) ? value : 0;
			if (number > 0 && number < 0.001) return '<0.1%';
			return (number * 100).toFixed(1) + '%';
		}

		/**
		 * One guarded part-over-whole ratio, so every share on the page agrees.
		 * @param part - numerator.
		 * @param whole - denominator.
		 * @returns the ratio in `[0,1]`, or 0 when the whole is empty.
		 */
		function shareOf(part, whole) {
			var numerator = typeof part === 'number' && Number.isFinite(part) ? part : 0;
			var denominator = typeof whole === 'number' && Number.isFinite(whole) ? whole : 0;
			return denominator > 0 ? numerator / denominator : 0;
		}

		/**
		 * Format an age through the host's own relative-time rule, so the sidebar
		 * and the tables read the same way as every other DSH timestamp.
		 * @param value - epoch milliseconds.
		 * @returns the relative text, or an empty string.
		 */
		function fmtAge(value) {
			if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
			if (typeof P.relativeTime !== 'function') return fmtStamp(value);
			var age;
			try {
				age = P.relativeTime(value, Date.now());
			} catch (error) {
				return fmtStamp(value);
			}
			if (age === null || typeof age !== 'object' || typeof age.unit !== 'string') return fmtStamp(value);
			if (age.unit === 'now') return t('age.now');
			return t('age.' + age.unit, { n: age.n });
		}

		/**
		 * Format an epoch timestamp as `MM-DD HH:MM`.
		 * @param value - epoch milliseconds.
		 * @returns the display text, or an empty string.
		 */
		function fmtStamp(value) {
			if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
			var date = new Date(value);
			var month = String(date.getMonth() + 1).padStart(2, '0');
			var day = String(date.getDate()).padStart(2, '0');
			var hour = String(date.getHours()).padStart(2, '0');
			var minute = String(date.getMinutes()).padStart(2, '0');
			return month + '-' + day + ' ' + hour + ':' + minute;
		}

		/** @param day - `YYYY-MM-DD`. @returns `MM-DD`. */
		function fmtDay(day) {
			return typeof day === 'string' && day.length >= 10 ? day.slice(5) : String(day);
		}

		/**
		 * Format a month header for the year calendar.
		 * @param month - 1-12.
		 * @returns `11月` in Chinese, `Nov` in English.
		 */
		function fmtMonthShort(month) {
			var index = Math.min(Math.max(1, Math.round(Number(month) || 1)), 12) - 1;
			if (languageFamily() === 'zh') return (index + 1) + '月';
			return MONTH_SHORT[index];
		}

		/**
		 * Today's day key in the host's own day basis, which is the day the host
		 * bucketed history into. `zone` is the `timezone` object from the snapshot.
		 * @param zone - `{ name, offsetMinutes }` or `null`.
		 * @returns `YYYY-MM-DD`.
		 */
		function hostToday(zone) {
			return zoneDayKey(Date.now(), zone === null || zone === undefined ? null : zone);
		}

		/**
		 * How the host's day basis is shown to the reader.
		 * @param zone - `{ name, offsetMinutes }` or `null`.
		 * @returns the zone name, a `UTC±HH:MM` label, or `''` when the host
		 * reported no zone (an older host: the page then uses the local day and
		 * says nothing about a zone it does not know).
		 */
		function zoneLabel(zone) {
			if (zone === null || zone === undefined) return '';
			if (typeof zone.name === 'string' && zone.name !== '') return zone.name;
			if (typeof zone.offsetMinutes !== 'number' || !Number.isFinite(zone.offsetMinutes)) return '';
			var minutes = zone.offsetMinutes;
			var sign = minutes < 0 ? '-' : '+';
			var absolute = Math.abs(minutes);
			return 'UTC' + sign + pad2(Math.floor(absolute / 60)) + ':' + pad2(absolute % 60);
		}

		/**
		 * One caption fragment naming the pricing day basis.
		 * @param zone - `{ name, offsetMinutes }` or `null`.
		 * @returns ` · 计价时区 Asia/Shanghai`, or `''` when unknown.
		 */
		function zoneNote(zone) {
			var label = zoneLabel(zone);
			return label === '' ? '' : ' · ' + t('label.timezone') + ' ' + label;
		}

		export {
			setActiveCurrency,
			fmtTokens,
			bucketText,
			fmtMoney,
			fmtPercent,
			shareOf,
			fmtAge,
			fmtStamp,
			fmtDay,
			fmtMonthShort,
			hostToday,
			zoneLabel,
			zoneNote,
		};
		//#endregion

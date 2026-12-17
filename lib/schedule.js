/**
 * The pricing schedule and the calendar arithmetic both halves share.
 *
 * These functions used to exist twice — once against the host's price document
 * and once against the browser's draft — and the copies had already drifted
 * (`headInterval` fell back to `00:00`/`24:00` on the host and returned `null`
 * in the browser). There is one definition now: the host imports this module,
 * and `scripts/build-client.mjs` inlines it into `client.js` by stripping the
 * `export` keywords.
 *
 * Rules for this file: pure functions only, no imports, no `node:` builtins, no
 * environment reads — and every export must stay safe to inline.
 *
 * @module dsh-usage-quota/schedule
 */

/** @param value - candidate. @returns the value zero-padded to two digits. */
export function pad2(value) {
	return String(Math.trunc(Math.abs(value))).padStart(2, '0');
}

/**
 * Parse an `HH:MM` clock value; `24:00` is accepted as the end of day.
 * @param text - candidate value.
 * @returns minutes since midnight in `[0, 1440]`, or `null` when invalid.
 */
export function parseClock(text) {
	if (typeof text !== 'string') return null;
	const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
	if (match === null) return null;
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
	if (minutes > 59) return null;
	if (hours === 24 && minutes === 0) return 1440;
	if (hours > 23) return null;
	return hours * 60 + minutes;
}

/**
 * Render minutes since midnight back to `HH:MM`.
 * @param value - minutes in `[0, 1440]`.
 * @returns the clock text.
 */
export function formatClock(value) {
	const minutes = Math.max(0, Math.min(1440, Math.round(value)));
	return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}`;
}

/**
 * The interval a period claims on the weekday its window STARTS.
 * A window that crosses midnight runs to 24:00 here; its morning tail is
 * claimed on the following weekday by {@link tailInterval}.
 * @param period - normalized period or draft.
 * @param weekday - 0 = Sunday.
 * @returns `[from, to)` in minutes, or `null` when the weekday is not selected
 * or the window cannot be read.
 */
export function headInterval(period, weekday) {
	if (period === null || typeof period !== 'object') return null;
	const days = Array.isArray(period.days) ? period.days : [];
	if (days.length > 0 && days.indexOf(weekday) === -1) return null;
	if (period.allDay === true) return [0, 1440];
	const start = parseClock(period.start);
	const end = parseClock(period.end);
	if (start === null || end === null || start === end) return null;
	return end > start ? [start, end] : [start, 1440];
}

/**
 * The interval a period claims on one weekday because a window STARTED the day
 * before and crossed midnight into it.
 * @param period - normalized period or draft.
 * @param weekday - 0 = Sunday.
 * @returns `[0, to)` in minutes, or `null` when nothing crosses in.
 */
export function tailInterval(period, weekday) {
	if (period === null || typeof period !== 'object') return null;
	if (period.allDay === true) return null;
	const previous = (weekday + 6) % 7;
	const days = Array.isArray(period.days) ? period.days : [];
	if (days.length > 0 && days.indexOf(previous) === -1) return null;
	const start = parseClock(period.start);
	const end = parseClock(period.end);
	if (start === null || end === null || end >= start) return null;
	return [0, end];
}

/**
 * Does a period cover one hour-of-week slot? Hour granularity keeps the client
 * and the server in agreement without carrying minute histograms.
 * @param period - normalized period or draft.
 * @param weekday - 0 = Sunday.
 * @param hour - 0-23.
 * @returns whether the period claims that hour.
 */
export function periodCovers(period, weekday, hour) {
	const midpoint = hour * 60 + 30;
	const head = headInterval(period, weekday);
	if (head !== null && midpoint >= head[0] && midpoint < head[1]) return true;
	const tail = tailInterval(period, weekday);
	return tail !== null && midpoint >= tail[0] && midpoint < tail[1];
}

/**
 * Detect overlapping periods for one model. Every period is expanded into the
 * per-weekday spans it actually claims (including midnight tails) before the
 * pairwise comparison, so a wrapping window is checked on both of its days.
 * @param periods - normalized periods or drafts.
 * @returns a conflicting pair of indexes, or `null`.
 */
export function findOverlap(periods) {
	const list = Array.isArray(periods) ? periods : [];
	for (let weekday = 0; weekday < 7; weekday += 1) {
		const spans = [];
		for (let index = 0; index < list.length; index += 1) {
			const head = headInterval(list[index], weekday);
			if (head !== null) spans.push({ index, from: head[0], to: head[1] });
			const tail = tailInterval(list[index], weekday);
			if (tail !== null) spans.push({ index, from: tail[0], to: tail[1] });
		}
		for (let left = 0; left < spans.length; left += 1) {
			for (let right = left + 1; right < spans.length; right += 1) {
				if (spans[left].from < spans[right].to && spans[right].from < spans[left].to) {
					return [Math.min(spans[left].index, spans[right].index), Math.max(spans[left].index, spans[right].index)];
				}
			}
		}
	}
	return null;
}

/**
 * Route key used by both the projection state and the price document.
 * @param provider - provider id.
 * @param model - provider-owned model id.
 * @returns a stable key.
 */
export function routeKeyOf(provider, model) {
	return `${provider}\u0000${model}`;
}

/**
 * Hour-of-week slot for one instant (0 = Sunday 00:00, matching `Date#getDay`),
 * in the host process's own time zone — the basis the projection buckets on.
 * @param time - epoch milliseconds.
 * @returns the slot index in `[0, 167]`.
 */
export function slotOf(time) {
	const date = new Date(time);
	return date.getDay() * 24 + date.getHours();
}

/**
 * Host-local calendar day key for one instant.
 * @param time - epoch milliseconds.
 * @returns `YYYY-MM-DD`.
 */
export function dayOf(time) {
	const date = new Date(time);
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Epoch milliseconds of one day key interpreted as UTC midnight — a calendar
 * anchor that never shifts with the reader's time zone.
 * @param day - `YYYY-MM-DD`.
 * @returns epoch milliseconds, or `null` when the key is malformed.
 */
function dayAnchor(day) {
	if (typeof day !== 'string') return null;
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
	if (match === null) return null;
	const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	return Number.isFinite(time) ? time : null;
}

/**
 * Weekday of one day key, independent of the reader's time zone.
 * @param day - `YYYY-MM-DD`.
 * @returns the weekday, 0 = Sunday, or 0 for a malformed key.
 */
export function weekdayOfDay(day) {
	const anchor = dayAnchor(day);
	return anchor === null ? 0 : new Date(anchor).getUTCDay();
}

/**
 * Move one day key by whole calendar days.
 * @param day - `YYYY-MM-DD`.
 * @param delta - days to add (negative moves back).
 * @returns the new key; the input when it cannot be parsed.
 */
export function shiftDay(day, delta) {
	const anchor = dayAnchor(day);
	if (anchor === null) return day;
	const next = new Date(anchor + Math.trunc(delta) * 86_400_000);
	return `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
}

/**
 * `count` consecutive day keys ending at `endDay`, oldest first.
 * @param endDay - `YYYY-MM-DD`.
 * @param count - how many keys.
 * @returns the keys.
 */
export function dayWindow(endDay, count) {
	const total = Number.isInteger(count) && count > 0 ? count : 0;
	const days = [];
	for (let offset = total - 1; offset >= 0; offset -= 1) days.push(shiftDay(endDay, -offset));
	return days;
}

/** Cached `Intl.DateTimeFormat` instances, keyed by time zone. */
const zoneFormatters = new Map();

/**
 * One `Intl.DateTimeFormat` for a time zone, cached: building a formatter costs
 * far more than formatting with it, and the client calls this per render.
 * @param timeZone - IANA name.
 * @returns the formatter, or `null` when the zone is unusable here.
 */
function zoneFormatter(timeZone) {
	const cached = zoneFormatters.get(timeZone);
	if (cached !== undefined) return cached;
	let formatter = null;
	try {
		formatter = new Intl.DateTimeFormat('en-US', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		});
	} catch {
		formatter = null;
	}
	zoneFormatters.set(timeZone, formatter);
	return formatter;
}

/**
 * The host's IANA time zone name, when this runtime can name one.
 * @returns the zone name, or `''` when it is unknown.
 */
export function hostTimeZone() {
	try {
		const resolved = new Intl.DateTimeFormat().resolvedOptions().timeZone;
		return typeof resolved === 'string' ? resolved : '';
	} catch {
		return '';
	}
}

/**
 * Calendar day key of one instant read in UTC, used for an offset fallback.
 * @param time - epoch milliseconds.
 * @returns `YYYY-MM-DD`.
 */
function utcDayKey(time) {
	const date = new Date(time);
	return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Calendar day key of one instant in a named time zone.
 *
 * The usage page must agree with the host about which day a token belongs to:
 * the host buckets history by ITS local day, so the browser renders windows and
 * labels in that same zone instead of its own.
 *
 * @param time - epoch milliseconds.
 * @param timeZone - an IANA zone name, the snapshot's `{ name, offsetMinutes }`
 * descriptor, or something unusable (then the reader's own day is used).
 * @returns `YYYY-MM-DD`.
 */
export function zoneDayKey(time, timeZone) {
	const at = typeof time === 'number' && Number.isFinite(time) ? time : Date.now();
	const descriptor = timeZone !== null && typeof timeZone === 'object' ? timeZone : null;
	const name = typeof timeZone === 'string'
		? timeZone
		: (descriptor !== null && typeof descriptor.name === 'string' ? descriptor.name : '');
	if (name !== '') {
		const formatter = zoneFormatter(name);
		if (formatter !== null) {
			try {
				const parts = formatter.formatToParts(new Date(at));
				let year = '';
				let month = '';
				let day = '';
				for (const part of parts) {
					if (part.type === 'year') year = part.value;
					else if (part.type === 'month') month = part.value;
					else if (part.type === 'day') day = part.value;
				}
				if (year !== '' && month !== '' && day !== '') return `${year}-${pad2(Number(month))}-${pad2(Number(day))}`;
			} catch {
				// An unusable zone falls through to the offset, then to the local day.
			}
		}
	}
	// A runtime that cannot name its zone (or a zone this ICU build does not
	// know) still reported its offset, which is enough to place the instant.
	if (descriptor !== null && Number.isFinite(descriptor.offsetMinutes)) return utcDayKey(at + descriptor.offsetMinutes * 60_000);
	return dayOf(at);
}

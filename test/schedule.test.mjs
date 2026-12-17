/**
 * The pricing schedule and the calendar rules, on both halves' shared module.
 *
 * These assertions are the regression net for the duplicate-implementation
 * finding: the host validator and the browser preview now run the same
 * functions, so one input table covers what used to be two copies.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
	dayOf,
	dayWindow,
	formatClock,
	findOverlap,
	headInterval,
	parseClock,
	periodCovers,
	shiftDay,
	slotOf,
	tailInterval,
	weekdayOfDay,
	zoneDayKey,
} from '../lib/schedule.js';

test('parseClock accepts HH:MM and 24:00, rejects everything else', () => {
	assert.equal(parseClock('00:00'), 0);
	assert.equal(parseClock('9:05'), 545);
	assert.equal(parseClock('18:00'), 1080);
	assert.equal(parseClock('24:00'), 1440);
	assert.equal(parseClock('24:01'), null);
	assert.equal(parseClock('23:59'), 1439);
	assert.equal(parseClock(' 07:30 '), 450);
	assert.equal(parseClock('7:5'), null);
	assert.equal(parseClock('07:60'), null);
	assert.equal(parseClock(''), null);
	assert.equal(parseClock(null), null);
	assert.equal(parseClock(900), null);
});

test('formatClock round-trips through parseClock', () => {
	for (const text of ['00:00', '09:05', '18:00', '23:59', '24:00']) {
		assert.equal(formatClock(parseClock(text)), text);
	}
});

test('headInterval claims the start weekday and wraps to 24:00', () => {
	const peak = { days: [1, 2, 3, 4, 5], allDay: false, start: '09:00', end: '18:00' };
	assert.deepEqual(headInterval(peak, 1), [540, 1080]);
	assert.equal(headInterval(peak, 0), null);
	const night = { days: [], allDay: false, start: '18:00', end: '09:00' };
	assert.deepEqual(headInterval(night, 3), [1080, 1440]);
	const broken = { days: [], allDay: false, start: 'oops', end: '09:00' };
	assert.equal(headInterval(broken, 3), null);
	const allDay = { days: [], allDay: true };
	assert.deepEqual(headInterval(allDay, 6), [0, 1440]);
});

test('tailInterval claims the morning a wrapping window runs into', () => {
	const night = { days: [1, 2, 3, 4, 5], allDay: false, start: '18:00', end: '09:00' };
	// Monday night runs into Tuesday morning.
	assert.deepEqual(tailInterval(night, 2), [0, 540]);
	// Sunday night is not selected, so Monday morning is free.
	assert.equal(tailInterval(night, 1), null);
	assert.equal(tailInterval({ days: [], allDay: true }, 2), null);
	assert.equal(tailInterval({ days: [], allDay: false, start: '09:00', end: '18:00' }, 2), null);
});

test('periodCovers decides an hour by its midpoint', () => {
	const peak = { days: [1], allDay: false, start: '09:00', end: '18:00' };
	assert.equal(periodCovers(peak, 1, 8), false); // 08:30 — before
	assert.equal(periodCovers(peak, 1, 9), true); // 09:30 — inside
	assert.equal(periodCovers(peak, 1, 17), true); // 17:30 — inside
	assert.equal(periodCovers(peak, 1, 18), false); // 18:30 — after
	assert.equal(periodCovers({ days: [], allDay: true }, 4, 12), true);
});

test('findOverlap sees wrapping windows on both of their days', () => {
	const noOverlap = [
		{ days: [1, 2, 3, 4, 5], allDay: false, start: '09:00', end: '18:00' },
		{ days: [], allDay: false, start: '18:00', end: '09:00' },
	];
	assert.equal(findOverlap(noOverlap), null);
	const overlap = [
		{ days: [], allDay: false, start: '09:00', end: '18:00' },
		{ days: [], allDay: false, start: '17:00', end: '20:00' },
	];
	assert.deepEqual(findOverlap(overlap), [0, 1]);
	const crossMidnight = [
		{ days: [], allDay: false, start: '22:00', end: '06:00' },
		{ days: [], allDay: false, start: '05:00', end: '07:00' },
	];
	assert.deepEqual(findOverlap(crossMidnight), [0, 1]);
	assert.equal(findOverlap([]), null);
});

test('day keys are pure calendar arithmetic, not local time', () => {
	assert.equal(weekdayOfDay('2026-11-13'), 5); // Friday
	assert.equal(weekdayOfDay('2026-11-15'), 0); // Sunday
	assert.equal(shiftDay('2026-11-13', 1), '2026-11-14');
	assert.equal(shiftDay('2026-01-01', -1), '2025-12-31');
	assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
	assert.deepEqual(dayWindow('2026-11-13', 3), ['2026-11-11', '2026-11-12', '2026-11-13']);
	assert.deepEqual(dayWindow('2026-11-13', 0), []);
});

test('zoneDayKey reads the day in the given zone, not the reader zone', () => {
	// 2026-11-13T17:30:00Z is 2026-11-14 01:30 in Shanghai and still the 13th in UTC.
	const at = Date.UTC(2026, 10, 13, 17, 30);
	assert.equal(zoneDayKey(at, 'Asia/Shanghai'), '2026-11-14');
	assert.equal(zoneDayKey(at, 'UTC'), '2026-11-13');
	// An unusable zone falls back to the local day and never throws.
	assert.equal(typeof zoneDayKey(at, 'Not/AZone'), 'string');
	assert.equal(typeof zoneDayKey(at, ''), 'string');
	assert.equal(dayOf(at).length, 10);
});

test('zoneDayKey accepts the snapshot descriptor, and uses its offset when the name is unusable', () => {
	const at = Date.UTC(2026, 10, 13, 17, 30);
	assert.equal(zoneDayKey(at, { name: 'Asia/Shanghai', offsetMinutes: 480 }), '2026-11-14');
	assert.equal(zoneDayKey(at, { name: '', offsetMinutes: 480 }), '2026-11-14');
	assert.equal(zoneDayKey(at, { name: 'Not/AZone', offsetMinutes: 0 }), '2026-11-13');
	assert.equal(zoneDayKey(at, { name: 'Not/AZone', offsetMinutes: 480 }), '2026-11-14');
	assert.equal(zoneDayKey(at, null), dayOf(at));
});

test('slotOf buckets by host-local weekday and hour', () => {
	const local = new Date(2026, 10, 15, 13, 0).getTime(); // Sunday 13:00 local
	assert.equal(slotOf(local), 0 * 24 + 13);
	const monday = new Date(2026, 10, 16, 0, 30).getTime();
	assert.equal(slotOf(monday), 1 * 24 + 0);
});

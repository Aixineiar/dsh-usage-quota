/**
 * Behaviour of the client's pure pricing, draft and derivation logic.
 *
 * These tests execute the real shared modules (`client/src/pricing-core.js`,
 * `pricing.js`, `usage-core.js`, `format.js`, `text.js`) — the same code the
 * bundle inlines — instead of asserting substrings of the generated bundle.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
	rateFor,
	totalsRate,
	hasPrice,
	costOfBands,
	costOfTotals,
	moneyOf,
	mergeBands,
	validateDraft,
	modeOf,
	rateText,
	numericRates,
	draftEntryHasPrice,
	shouldConfirmRemove,
	canSavePrices,
	slotRatesFor,
	pricingCacheStats,
} from '../client/src/pricing-core.js';
import { cloneDraft, cloneEntry, draftPayload, periodRangeText, manualModelLabels } from '../client/src/pricing.js';
import { deriveUsage, estimateModel } from '../client/src/usage-core.js';
import { bucketText } from '../client/src/format.js';
import { TEXT, setHostTranslate } from '../client/src/text.js';

/** One price period builder. */
function period(days, allDay, start, end, input, output, cacheRead) {
	return { id: `p-${start}-${end}`, label: '', days, allDay, start, end, input, output, cacheRead };
}

/** Weekday 09:00-18:00 at 2 / 4 / 0.5, everything else 1 / 2 / 0.25. */
function peakOffpeak() {
	return {
		periods: [
			period([1, 2, 3, 4, 5], false, '09:00', '18:00', 2, 4, 0.5),
			period([], false, '18:00', '09:00', 1, 2, 0.25),
		],
		default: { input: 0, output: 0, cacheRead: 0 },
	};
}

/** Slot index for weekday (0 = Sunday) and hour. */
function slot(weekday, hour) {
	return weekday * 24 + hour;
}

/** Run one assertion with a temporary `navigator.language`. */
function withLanguage(language, run) {
	const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
	Object.defineProperty(globalThis, 'navigator', { value: { language }, configurable: true });
	try {
		return run();
	} finally {
		if (original === undefined) delete globalThis.navigator;
		else Object.defineProperty(globalThis, 'navigator', original);
	}
}

test('rateFor prices covered slots and returns ZERO_RATE for uncovered slots', () => {
	const rules = peakOffpeak();
	// Monday 10:00 is inside the workday peak window; Monday 20:00 is off-peak.
	const peak = rateFor(rules, 1, 10);
	assert.equal(peak.input, 2);
	assert.equal(peak.output, 4);
	const off = rateFor(rules, 1, 20);
	assert.equal(off.input, 1);
	assert.equal(off.output, 2);
	// Saturday 12:00 is not covered by either period.
	const free = rateFor(rules, 6, 12);
	assert.equal(free.input, 0);
	assert.equal(free.output, 0);
	assert.equal(free.cacheRead, 0);
	// A wrapping window 18:00-09:00 covers the next morning's early hours.
	assert.equal(rateFor(rules, 2, 3).input, 1);
	// 24:00 is accepted as the end of day: [22:00, 24:00) keeps 22:00.
	const late = { periods: [period([], false, '22:00', '24:00', 3, 6, 0)] };
	assert.equal(rateFor(late, 3, 22).input, 3);
	assert.equal(rateFor(late, 3, 23).input, 3);
	assert.equal(rateFor(late, 3, 0).input, 0);
	// Invalid rules are free, never an exception.
	assert.equal(rateFor(null, 1, 10).input, 0);
	assert.equal(rateFor({}, 1, 10).input, 0);
});

test('D7-#3: a non-zero legacy default never prices uncovered hours or marks a model priced', () => {
	const legacy = {
		default: { input: 10, output: 20, cacheRead: 30 },
		periods: [period([1, 2, 3, 4, 5], false, '09:00', '18:00', 2, 4, 0.5)],
	};
	// Monday 20:00 is uncovered even though default carries numbers.
	const uncovered = rateFor(legacy, 1, 20);
	assert.equal(uncovered.input, 0);
	assert.equal(uncovered.output, 0);
	assert.equal(costOfTotals({ uncachedInput: 1_000_000, output: 0, cacheRead: 0 }, uncovered), 0);
	// One million uncached tokens in Sunday 20:00 (slot 20) cost nothing.
	assert.equal(costOfBands({ [slot(0, 20)]: [1_000_000, 0, 0, 0] }, legacy), 0);
	// The covered Monday 10:00 slot still uses the period's 2/1M input rate.
	assert.equal(costOfBands({ [slot(1, 10)]: [1_000_000, 0, 0, 0] }, legacy), 2);

	// An entry whose only rates live in `default` is unpriced.
	const defaultOnly = { default: { input: 10, output: 20, cacheRead: 30 }, periods: [] };
	assert.equal(hasPrice(defaultOnly), false);
	assert.equal(moneyOf(defaultOnly, { uncachedInput: 1_000_000, output: 0, cacheRead: 0 }), null);
	assert.equal(rateNumberField(totalsRate(defaultOnly), 'input'), 0);
	assert.equal(hasPrice(legacy), true);
	assert.equal(hasPrice({ default: { input: 0, output: 0, cacheRead: 0 }, periods: [period([], true, '', '', 0, 0, 0)] }), false);
	// Draft entries carry string rates; they count as priced too.
	assert.equal(hasPrice({ periods: [{ input: '2', output: '', cacheRead: '0' }] }), true);
	assert.equal(hasPrice({ periods: [{ input: '0', output: '0', cacheRead: '0' }] }), false);
	assert.equal(hasPrice(null), false);
});

/** Read one numeric field without depending on the export name. */
function rateNumberField(rate, field) {
	return Number(rate === null || rate === undefined ? 0 : rate[field]) || 0;
}

test('totalsRate picks the first priced period and falls back to the first period, never default', () => {
	const zero = period([], true, '', '', 0, 0, 0);
	const priced = period([], true, '', '', 1.5, 3, 0);
	const second = period([], true, '', '', 9, 9, 9);
	assert.equal(totalsRate({ periods: [zero, priced, second], default: { input: 7, output: 7, cacheRead: 7 } }).input, 1.5);
	assert.deepEqual(totalsRate({ periods: [zero, second] }), second, 'a zero-rate first period is skipped in favour of the first priced one');
	assert.deepEqual(totalsRate({ periods: [zero, { ...zero, input: 0 }, { ...zero, id: 'z2' }] }), zero, 'all-zero periods fall back to the first declared period');
	assert.equal(totalsRate({ periods: [second, priced] }).input, 9, 'the first priced period wins even when a later one is cheaper');
	assert.equal(rateNumberField(totalsRate({ periods: [], default: { input: 7, output: 7, cacheRead: 7 } }), 'input'), 0);
	assert.equal(rateNumberField(totalsRate(null), 'input'), 0);
	assert.equal(rateNumberField(totalsRate({}), 'input'), 0);
});

test('costOfBands and costOfTotals follow the documented per-slot golden values', () => {
	const rules = peakOffpeak();
	// Monday 10:00 peak: 1M*2 + 2M*4 + 4M*0.5 = 2 + 8 + 2 = 12.
	assert.equal(costOfBands({ [slot(1, 10)]: [1_000_000, 2_000_000, 4_000_000, 0] }, rules), 12);
	// Monday 20:00 off-peak: 1M*1 + 2M*2 + 4M*0.25 = 1 + 4 + 1 = 6.
	assert.equal(costOfBands({ [slot(1, 20)]: [1_000_000, 2_000_000, 4_000_000, 0] }, rules), 6);
	// cacheWrite (index 3) is counted but never priced.
	assert.equal(costOfBands({ [slot(1, 10)]: [0, 0, 0, 9_000_000] }, rules), 0);
	// Several slots add up; malformed entries are ignored.
	const both = {
		[slot(1, 10)]: [1_000_000, 0, 0, 0],
		[slot(1, 20)]: [0, 1_000_000, 0, 0],
		'999': [1_000_000, 0, 0, 0],
		'abc': [1_000_000, 0, 0, 0],
		'short': [1, 2],
	};
	assert.equal(costOfBands(both, rules), 4);
	assert.equal(costOfBands(null, rules), 0);
	assert.equal(costOfBands({ [slot(1, 10)]: [1_000_000, 0, 0, 0] }, null), 0);
	assert.equal(costOfTotals({ uncachedInput: 1_000_000, output: 1_000_000, cacheRead: 1_000_000 }, { input: 2, output: 4, cacheRead: 0.5 }), 6.5);
	assert.equal(costOfTotals(null, { input: 2 }), 0);
});

test('moneyOf prices banded records exactly and falls back for any tokens bands do not cover', () => {
	const rules = peakOffpeak();
	// Fully covered record: exact bands cost.
	const coveredRecord = { uncachedInput: 1_000_000, output: 2_000_000, cacheRead: 4_000_000 };
	const exact = moneyOf(rules, coveredRecord, { [slot(1, 10)]: [1_000_000, 2_000_000, 4_000_000, 0] });
	assert.deepEqual(exact, { value: 12, exact: true });
	// No bands at all: every bucket uses totalsRate (first priced period = peak 2/4/0.5).
	assert.deepEqual(moneyOf(rules, coveredRecord), { value: 12, exact: false });
	// Bands cover only part of the record: covered part by slot rates, missing by totalsRate.
	// covered: 1M*2 + 0.5M*4 + 1M*0.5 = 4.5; missing: output 1.5M*4 + cacheRead 3M*0.5 = 7.5; total 12.
	const mixed = moneyOf(rules, coveredRecord, { [slot(1, 10)]: [1_000_000, 500_000, 1_000_000, 0] });
	assert.deepEqual(mixed, { value: 12, exact: false });
	// A band map that covers the tokens but sits in uncovered hours costs zero, not the default.
	const legacy = { default: { input: 10, output: 0, cacheRead: 0 }, periods: [period([1, 2, 3, 4, 5], false, '09:00', '18:00', 2, 4, 0.5)] };
	assert.deepEqual(
		moneyOf(legacy, { uncachedInput: 1_000_000, output: 0, cacheRead: 0 }, { [slot(0, 20)]: [1_000_000, 0, 0, 0] }),
		{ value: 0, exact: true },
	);
	// Unpriced entries yield null.
	assert.equal(moneyOf(null, coveredRecord), null);
	assert.equal(moneyOf({ periods: [], default: { input: 5, output: 5, cacheRead: 5 } }, coveredRecord), null);
});

test('mergeBands sums four-tuples per slot and ignores malformed maps', () => {
	const target = {};
	mergeBands(target, { '34': [1, 2, 3, 4], 'bad': [1, 2] });
	mergeBands(target, { '34': [10, 20, 30, 40], '44': [5, 0, 0, 0] });
	assert.deepEqual(target, { '34': [11, 22, 33, 44], '44': [5, 0, 0, 0] });
	mergeBands(target, null);
	mergeBands(target, 'nope');
	assert.deepEqual(target, { '34': [11, 22, 33, 44], '44': [5, 0, 0, 0] });
});

test('validateDraft catches bad clocks, empty windows and overlaps per model and period', () => {
	const docs = value => ({ models: { M: value } });
	assert.deepEqual(validateDraft(docs({ periods: peakOffpeak().periods })), { ok: true });
	assert.deepEqual(validateDraft(docs({ periods: [period([], false, '9am', '18:00', 1, 1, 0)] })), { ok: false, error: 'error.time', key: 'M', index: 0 });
	assert.deepEqual(validateDraft(docs({ periods: [period([], false, '09:00', '09:00', 1, 1, 0)] })), { ok: false, error: 'error.emptyWindow', key: 'M', index: 0 });
	const overlap = validateDraft(docs({ periods: [period([], true, '', '', 1, 0, 0), period([], false, '09:00', '10:00', 1, 0, 0)] }));
	assert.equal(overlap.ok, false);
	assert.equal(overlap.error, 'error.overlap');
	assert.equal(overlap.key, 'M');
	assert.equal(overlap.index, 0);
	// All-day periods ignore their clock text; a single all-day entry is valid.
	assert.deepEqual(validateDraft(docs({ periods: [period([], true, 'nonsense', 'nonsense', 1, 0, 0)] })), { ok: true });
	// Structurally empty documents are trivially valid.
	assert.deepEqual(validateDraft({ models: {} }), { ok: true });
	assert.deepEqual(validateDraft(null), { ok: true });
});

test('modeOf recognises the three templates and leaves hand-edited sets as custom', () => {
	const allday = [{ allDay: true, days: [], start: '', end: '' }];
	assert.equal(modeOf(allday), 'allday');
	const weekday = [
		{ allDay: true, days: [5, 4, 3, 2, 1], start: '', end: '' },
		{ allDay: true, days: [6, 0], start: '', end: '' },
	];
	assert.equal(modeOf(weekday), 'weekday');
	const peak = [
		period([5, 4, 3, 2, 1], false, '09:00', '18:00', '2', '4', '0'),
		period([], false, '18:00', '09:00', '1', '2', '0'),
	];
	assert.equal(modeOf(peak), 'peak');
	assert.equal(modeOf([period([1], false, '10:00', '11:00', 1, 1, 0)]), null);
	assert.equal(modeOf([]), null);
	assert.equal(modeOf(null), null);
	assert.equal(modeOf([{ allDay: true, days: [1], start: '', end: '' }]), null);
});

test('draft round-trip keeps periods, zeroes default and never mutates the stored document', () => {
	const stored = {
		version: 2,
		currency: 'USD',
		unit: 'per-1M-tokens',
		models: {
			'model\u0000M': {
				default: { input: 10, output: 20, cacheRead: 30 },
				periods: [
					period([1, 2, 3, 4, 5], false, '09:00', '18:00', 2, 4, 0.5),
					period([], false, '18:00', '09:00', 1, 2, 0.25),
				],
			},
		},
	};
	const snapshot = JSON.stringify(stored);
	const draft = cloneDraft(stored);
	assert.equal(JSON.stringify(stored), snapshot, 'cloneDraft does not mutate its input');
	assert.equal(draft.currency, 'USD');
	assert.deepEqual(draft.models['model\u0000M'].default, { input: '0', output: '0', cacheRead: '0' });
	assert.equal(draft.models['model\u0000M'].periods.length, 2);
	assert.equal(draft.models['model\u0000M'].periods[0].input, '2');
	assert.equal(draft.models['model\u0000M'].periods[1].cacheRead, '0.25');
	const payload = draftPayload(draft);
	assert.equal(payload.version, 2);
	assert.equal(payload.unit, 'per-1M-tokens');
	assert.equal(payload.currency, 'USD');
	assert.deepEqual(payload.models['model\u0000M'].default, { input: 0, output: 0, cacheRead: 0 });
	assert.deepEqual(payload.models['model\u0000M'].periods[0], {
		id: 'p-09:00-18:00',
		label: '',
		days: [1, 2, 3, 4, 5],
		allDay: false,
		start: '09:00',
		end: '18:00',
		input: 2,
		output: 4,
		cacheRead: 0.5,
	});
	// Unsupported currency falls back to the default; empty model map is kept.
	const fallback = draftPayload(cloneDraft({ currency: 'EUR', models: {} }));
	assert.equal(fallback.currency, 'CNY');
	assert.deepEqual(fallback.models, {});
	// Draft edits (currency, text rates) flow to the payload.
	const empty = cloneDraft(null);
	assert.equal(empty.currency, 'CNY');
	assert.equal(empty.models && Object.keys(empty.models).length, 0);
});

test('D7-#3 draft migration: a legacy default-only entry becomes one all-day period and saves default zero', () => {
	const draftEntry = cloneEntry({ default: { input: 10, output: 20, cacheRead: 30 }, periods: [] });
	assert.deepEqual(draftEntry.default, { input: '0', output: '0', cacheRead: '0' });
	assert.equal(draftEntry.periods.length, 1);
	assert.equal(draftEntry.periods[0].allDay, true);
	assert.equal(draftEntry.periods[0].input, '10');
	assert.equal(draftEntry.periods[0].output, '20');
	assert.equal(draftEntry.periods[0].cacheRead, '30');
	const payload = draftPayload({ version: 2, currency: 'CNY', unit: 'per-1M-tokens', models: { M: draftEntry } });
	assert.deepEqual(payload.models.M.default, { input: 0, output: 0, cacheRead: 0 });
	assert.equal(payload.models.M.periods[0].input, 10);
	// With periods present the legacy default is dropped, not folded in.
	const withPeriods = cloneEntry({ default: { input: 99, output: 99, cacheRead: 99 }, periods: [period([], true, '', '', 3, 0, 0)] });
	assert.equal(withPeriods.periods.length, 1);
	assert.equal(withPeriods.periods[0].input, '3');
	assert.deepEqual(withPeriods.default, { input: '0', output: '0', cacheRead: '0' });
});

test('rateText, numericRates and periodRangeText handle zero, text and weekday captions', () => {
	assert.equal(rateText({ input: 0, output: '2.5', cacheRead: -1 }, 'output'), '2.5');
	assert.equal(rateText({ input: 0, output: '2.5', cacheRead: -1 }, 'cacheRead'), '');
	assert.deepEqual(numericRates({ input: '2', output: '', cacheRead: '0.125' }), { input: 2, output: 0, cacheRead: 0.125 });
	withLanguage('zh-CN', () => {
		const text = periodRangeText({ days: [1, 2, 3, 4, 5], allDay: false, start: '09:00', end: '18:00' });
		assert.ok(text.includes('09:00–18:00'));
		assert.ok(text.includes(TEXT.zh['day.mon']));
		assert.equal(periodRangeText({ days: [], allDay: true, start: '', end: '' }), TEXT.zh['label.allDays'] + ' · ' + TEXT.zh['label.allDay']);
	});
	withLanguage('en-US', () => {
		const text = periodRangeText({ days: [0], allDay: true, start: '', end: '' });
		assert.equal(text, 'Sun · ' + TEXT.en['label.allDay']);
	});
});

test('delete confirmation depends on drafted or saved period prices, not legacy defaults', () => {
	const pricedDraft = { default: { input: '0', output: '0', cacheRead: '0' }, periods: [{ input: '2', output: '', cacheRead: '' }] };
	const emptyDraft = { default: { input: '0', output: '0', cacheRead: '0' }, periods: [{ input: '', output: '', cacheRead: '' }] };
	assert.equal(draftEntryHasPrice(pricedDraft), true);
	assert.equal(draftEntryHasPrice(emptyDraft), false);
	assert.equal(draftEntryHasPrice(undefined), false);
	assert.equal(shouldConfirmRemove(undefined, undefined), false);
	assert.equal(shouldConfirmRemove(emptyDraft, { periods: [period([], true, '', '', 0, 0, 0)] }), false);
	assert.equal(shouldConfirmRemove(undefined, { periods: [period([], true, '', '', 2, 0, 0)] }), true);
	assert.equal(shouldConfirmRemove(pricedDraft, undefined), true);
	// A legacy saved default alone is not a price any more.
	assert.equal(shouldConfirmRemove(emptyDraft, { default: { input: 10, output: 0, cacheRead: 0 }, periods: [] }), false);
});

test('canSavePrices guards loaded, saving, loading and dirty states', () => {
	assert.equal(canSavePrices({ loaded: true, status: 'ready' }, true), true);
	assert.equal(canSavePrices({ loaded: true, status: 'ready' }, false), false);
	assert.equal(canSavePrices({ loaded: true, status: 'saving' }, true), false);
	assert.equal(canSavePrices({ loaded: true, status: 'loading' }, true), false);
	assert.equal(canSavePrices({ loaded: false, status: 'ready' }, true), false);
	assert.equal(canSavePrices({ loaded: false, status: 'error' }, true), false);
	// A failed save keeps the loaded document so the user can retry.
	assert.equal(canSavePrices({ loaded: true, status: 'error' }, true), true);
	assert.equal(canSavePrices(null, true), false);
	assert.equal(canSavePrices(undefined, true), false);
});

/** Synthetic snapshot with one model and two sessions: old (no bands) + new (bands). */
function mixedSnapshot() {
	const key = 'prov\u0000M';
	return {
		ok: true,
		models: [{
			key,
			provider: 'prov',
			model: 'M',
			uncachedInput: 1_001_000,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total: 1_001_000,
			requests: 2,
			sessions: 2,
			lastAt: 2,
		}],
		sessions: [
			{
				sessionId: 'old-A',
				title: 'old',
				updatedAt: 1,
				total: 1_000_000,
				requests: 1,
				models: [{ key, provider: 'prov', model: 'M', uncachedInput: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0, total: 1_000_000, requests: 1 }],
			},
			{
				sessionId: 'new-B',
				title: 'new',
				updatedAt: 2,
				total: 1_000,
				requests: 1,
				models: [{
					key, provider: 'prov', model: 'M', uncachedInput: 1_000, output: 0, cacheRead: 0, cacheWrite: 0, total: 1_000, requests: 1,
					bands: { [slot(1, 10)]: [1_000, 0, 0, 0] },
				}],
			},
		],
		totals: { uncachedInput: 1_001_000, output: 0, cacheRead: 0, cacheWrite: 0, total: 1_001_000, requests: 2, sessions: 2, models: 1 },
		days: [],
	};
}

test('D7-#4: mixed old (no bands) + new (with bands) history prices the old tokens instead of dropping them', () => {
	const key = 'prov\u0000M';
	const snapshot = mixedSnapshot();
	const doc = { models: { [key]: peakOffpeak() } };
	const derived = deriveUsage(snapshot, doc);
	assert.equal(derived.models.length, 1);
	const row = derived.models[0];
	// old A at totalsRate (peak 2/1M) = 2.0; new B at band rate = 0.002.
	assert.ok(Math.abs(row.money - 2.002) < 1e-12, `model money ${row.money}`);
	assert.equal(row.exact, false, 'mixed history is an estimate and must warn');
	assert.equal(derived.money, row.money);
	assert.equal(derived.priced, 1);
	assert.equal(derived.partialMoney, true);

	// The session table agrees with the model table.
	const oldRow = derived.sessions.find(entry => entry.session.sessionId === 'old-A');
	const newRow = derived.sessions.find(entry => entry.session.sessionId === 'new-B');
	assert.ok(Math.abs(oldRow.money - 2.0) < 1e-12);
	assert.equal(oldRow.exact, false);
	assert.ok(Math.abs(newRow.money - 0.002) < 1e-12);
	assert.equal(newRow.exact, true);
	assert.ok(Math.abs(oldRow.money + newRow.money - row.money) < 1e-12, 'session rows reconcile with the model row');

	// Price-page estimates use the same fallback: mixed equals the model row, a
	// no-bands model shows its fallback estimate rather than a dash.
	const mixedEstimate = estimateModel(snapshot, key, doc.models[key]);
	assert.ok(Math.abs(mixedEstimate.value - 2.002) < 1e-12);
	assert.equal(mixedEstimate.exact, false);
	const draftEntry = { periods: peakOffpeak().periods.map(p => ({ ...p, input: String(p.input), output: String(p.output), cacheRead: String(p.cacheRead) })) };
	const draftEstimate = estimateModel(snapshot, key, draftEntry);
	assert.ok(Math.abs(draftEstimate.value - 2.002) < 1e-12);
	assert.equal(draftEstimate.exact, false);
	// A model whose sessions all lack bands still estimates with totalsRate.
	const oldOnly = { sessions: [snapshot.sessions[0]] };
	const fallbackEstimate = estimateModel(oldOnly, key, draftEntry);
	assert.ok(Math.abs(fallbackEstimate.value - 2.0) < 1e-12);
	assert.equal(fallbackEstimate.exact, false);
	// An unpriced entry has no estimate.
	assert.equal(estimateModel(snapshot, key, { periods: [] }), null);
});

test('D7-#4: fully banded history is exact and does not warn; unpriced models stay null', () => {
	const key = 'prov\u0000M';
	const snapshot = mixedSnapshot();
	snapshot.sessions = [snapshot.sessions[1]];
	snapshot.models[0].uncachedInput = 1_000;
	snapshot.models[0].total = 1_000;
	snapshot.models[0].sessions = 1;
	const doc = { models: { [key]: peakOffpeak() } };
	const derived = deriveUsage(snapshot, doc);
	assert.ok(Math.abs(derived.models[0].money - 0.002) < 1e-12);
	assert.equal(derived.models[0].exact, true);
	assert.equal(derived.partialMoney, false);
	assert.equal(derived.sessions[0].exact, true);
	assert.ok(Math.abs(estimateModel(snapshot, key, doc.models[key]).value - 0.002) < 1e-12);

	// Unpriced model: no money, not counted as priced, no estimate.
	const unpriced = deriveUsage(snapshot, { models: {} });
	assert.equal(unpriced.models[0].money, null);
	assert.equal(unpriced.models[0].exact, true);
	assert.equal(unpriced.priced, 0);
	assert.equal(unpriced.money, 0);
	assert.equal(unpriced.partialMoney, false);
	assert.equal(unpriced.sessions[0].money, null);
});

test('D7-#3: uncovered hour bands cost zero and a default-only document leaves the model unpriced', () => {
	const key = 'prov\u0000M';
	const legacyDoc = {
		models: {
			[key]: {
				default: { input: 10, output: 20, cacheRead: 30 },
				periods: [period([1, 2, 3, 4, 5], false, '09:00', '18:00', 2, 4, 0.5)],
			},
		},
	};
	const snapshot = {
		models: [{ key, provider: 'prov', model: 'M', uncachedInput: 5_000_000, output: 0, cacheRead: 0, cacheWrite: 0, total: 5_000_000, requests: 1, sessions: 1 }],
		sessions: [{
			sessionId: 's', updatedAt: 1, total: 5_000_000, requests: 1,
			// Sunday 20:00 is covered by no period; the legacy default is non-zero.
			models: [{ key, provider: 'prov', model: 'M', uncachedInput: 5_000_000, output: 0, cacheRead: 0, cacheWrite: 0, total: 5_000_000, requests: 1, bands: { [slot(0, 20)]: [5_000_000, 0, 0, 0] } }],
		}],
	};
	const derived = deriveUsage(snapshot, legacyDoc);
	assert.equal(derived.models[0].money, 0);
	assert.equal(derived.models[0].exact, true);
	assert.equal(derived.money, 0);
	assert.equal(derived.partialMoney, false);
	assert.equal(derived.sessions[0].money, 0);
	assert.equal(estimateModel(snapshot, key, legacyDoc.models[key]).value, 0);

	// No periods at all: even a legacy default does not price the model.
	const defaultOnly = deriveUsage(snapshot, { models: { [key]: { default: { input: 10, output: 20, cacheRead: 30 }, periods: [] } } });
	assert.equal(defaultOnly.models[0].money, null);
	assert.equal(defaultOnly.priced, 0);
	assert.equal(defaultOnly.money, 0);
});

test('deriveUsage returns model bands, per-model colors and no removed view-model fields', () => {
	const key = 'prov\u0000M';
	const snapshot = mixedSnapshot();
	const derived = deriveUsage(snapshot, { models: { [key]: peakOffpeak() } }, ['c0', 'c1']);
	assert.deepEqual(derived.models[0].bands, { [slot(1, 10)]: [1_000, 0, 0, 0] });
	assert.equal(derived.models[0].color, 'c0');
	assert.equal(derived.colors[key], 'c0');
	assert.equal('buckets' in derived, false, 'D1-#1: the unused buckets field is gone');
	// Extra data (model.bands on aggregate not present; session rows carry totals only).
	assert.deepEqual(Object.keys(derived.sessions[0]), ['session', 'money', 'exact']);
	// Bands dropped by the host cap are treated as a fallback estimate.
	const dropped = deriveUsage(snapshot, { models: {} });
	dropped.partialMoney = false;
	snapshot.bandsDropped = true;
	assert.equal(deriveUsage(snapshot, { models: { [key]: peakOffpeak() } }).partialMoney, true);
});

test('D10-#1/TK-35: cacheWrite is shown as a fourth token class but never priced', () => {
	const words = { uncachedInput: 1000, output: 2000, cacheRead: 3000, cacheWrite: 4000, total: 10000 };
	withLanguage('zh-CN', () => {
		const text = bucketText(words);
		assert.ok(text.includes(TEXT.zh['kpi.cacheWrite'] + ' ' + '4.00k'), text);
		assert.ok(text.includes(TEXT.zh['kpi.uncached'] + ' ' + '1.00k'), text);
		assert.ok(text.includes(TEXT.zh['kpi.output'] + ' ' + '2.00k'), text);
		assert.ok(text.includes(TEXT.zh['th.rate.cacheRead'] + ' ' + '3.00k'), text);
	});
	withLanguage('en-US', () => {
		const text = bucketText(words);
		assert.ok(text.includes('Cache write 4.00k'), text);
	});
	// Pricing ignores cacheWrite entirely: same cost with and without it.
	const key = 'prov\u0000M';
	const base = { key, provider: 'prov', model: 'M', uncachedInput: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0, total: 1_000_000 };
	const withWrite = { ...base, cacheWrite: 9_000_000, total: 10_000_000 };
	const bands = { [slot(1, 10)]: [1_000_000, 0, 0, 9_000_000] };
	const rules = peakOffpeak();
	assert.equal(moneyOf(rules, base, bands).value, 2);
	assert.equal(moneyOf(rules, withWrite, bands).value, 2);
	const snapshot = {
		models: [withWrite],
		sessions: [{ sessionId: 's', updatedAt: 1, total: 10_000_000, requests: 1, models: [{ ...withWrite, bands }] }],
	};
	const derived = deriveUsage(snapshot, { models: { [key]: rules } });
	assert.equal(derived.money, 2);
	assert.equal(derived.models[0].exact, true);
});

test('TK-35/TK-36/T-Web-#2 strings: zh and en dictionaries share keys and state the new contract', () => {
	assert.deepEqual(Object.keys(TEXT.zh).sort(), Object.keys(TEXT.en).sort());
	for (const language of ['zh', 'en']) {
		for (const [key, value] of Object.entries(TEXT[language])) {
			assert.equal(typeof value, 'string', `${language}.${key}`);
			if (key !== 'pager.unit') assert.notEqual(value.trim(), '', `${language}.${key} is not empty`);
		}
	}
	// Totals include four classes; cache writes are counted but not priced.
	assert.ok(TEXT.zh['tip.total'].includes('四类'));
	assert.ok(TEXT.zh['tip.total'].includes('缓存写入'));
	assert.ok(TEXT.zh['tip.total'].includes('不参与'));
	assert.ok(TEXT.en['tip.total'].includes('four token classes'));
	assert.ok(TEXT.en['tip.total'].includes('cache write'));
	assert.ok(TEXT.en['tip.total'].includes('not priced'));
	assert.ok(TEXT.zh['tip.cost'].includes('缓存写不参与计价'));
	assert.ok(TEXT.en['tip.cost'].includes('cache writes are not priced'));
	// Archive wording: sessions still in the host log count in both modes.
	assert.ok(TEXT.zh['tip.archive'].includes('两种模式都会计入'));
	assert.ok(TEXT.zh['tip.archive'].includes('不在日志里'));
	assert.ok(TEXT.en['tip.archive'].includes('both modes'));
	assert.ok(TEXT.en['tip.archive'].includes('no longer in the log'));
	assert.ok(TEXT.zh['tip.archive'].includes('折回'));
	assert.ok(TEXT.en['tip.archive'].includes('only adds archived sessions'));
	// Partial means incomplete read/timeout/startup backfill — never a 400 cap.
	assert.ok(TEXT.zh['warn.partial'].includes('读取失败'));
	assert.ok(TEXT.zh['warn.partial'].includes('首启回填'));
	assert.ok(!TEXT.zh['warn.partial'].includes('400'));
	assert.ok(TEXT.en['warn.partial'].includes('read failure'));
	assert.ok(TEXT.en['warn.partial'].includes('startup backfill'));
	assert.ok(!TEXT.en['warn.partial'].includes('400'));
	// Fallback estimate wording describes missing/truncated hour detail.
	assert.ok(TEXT.zh['warn.omitted'].includes('缺失部分'));
	assert.ok(TEXT.zh['warn.omitted'].includes('首个已定价时段'));
	assert.ok(TEXT.en['warn.omitted'].includes('missing part'));
	assert.ok(TEXT.en['warn.omitted'].includes('first priced period'));
	// Read-failure copy promises the original file stays untouched.
	assert.ok(TEXT.zh['error.pricesUnreadable'].includes('原文件不会被覆盖'));
	assert.ok(TEXT.en['error.pricesUnreadable'].includes('left untouched'));
	// Manual add-model labels come from the dictionary in both languages.
	withLanguage('zh-CN', () => {
		setHostTranslate(null);
		const labels = manualModelLabels();
		assert.deepEqual(labels, { provider: '提供商', model: '模型' });
	});
	withLanguage('en-US', () => {
		setHostTranslate(null);
		const labels = manualModelLabels();
		assert.deepEqual(labels, { provider: 'Provider', model: 'Model' });
	});
});

test('slotRatesFor caches per price entry and exposes cache stats to the regression suite', () => {
	const rules = peakOffpeak();
	const first = slotRatesFor(rules);
	const before = pricingCacheStats();
	const again = slotRatesFor(rules);
	const after = pricingCacheStats();
	assert.equal(first, again, 'the same entry reuses its 168 slot rates');
	assert.equal(after.builds, before.builds);
	assert.ok(after.hits >= before.hits + 1);
	assert.equal(first.length, 168);
	// The peak/offpeak schedule covers everything in this fixture.
	assert.equal(first[slot(1, 10)].input, 2);
	assert.equal(first[slot(1, 20)].input, 1);
	// A fresh entry (new doc) builds its own slot table.
	const fresh = slotRatesFor(peakOffpeak());
	assert.notEqual(fresh, first);
	assert.ok(pricingCacheStats().builds >= after.builds + 1);
	// Changing the periods array invalidates the cache line for that entry.
	const mutable = peakOffpeak();
	slotRatesFor(mutable);
	const bumped = pricingCacheStats().builds;
	mutable.periods = [period([], true, '', '', 5, 0, 0)];
	assert.equal(slotRatesFor(mutable)[0].input, 5);
	assert.equal(pricingCacheStats().builds, bumped + 1);
});

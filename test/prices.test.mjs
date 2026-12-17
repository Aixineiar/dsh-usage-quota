/**
 * The price document: what the host accepts, normalizes and serves.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { emptyDocument, normalizeDocument } from '../lib/prices.js';
import { DEFAULT_CURRENCY, PRICES_UNIT, PRICES_VERSION } from '../lib/shared.js';

/**
 * @param models - model map.
 * @param extra - extra document fields.
 * @returns a submission body.
 */
function body(models, extra = {}) {
	return { version: PRICES_VERSION, models, ...extra };
}

const entry = {
	default: { input: 1, output: 2, cacheRead: 0.5 },
	periods: [{ id: 'peak', label: 'peak', days: [1, 2, 3], allDay: false, start: '09:00', end: '18:00', input: 3, output: 6, cacheRead: 1 }],
};

test('a document round-trips and keeps its currency', () => {
	const result = normalizeDocument(body({ 'p\u0000m': entry }, { currency: 'USD' }));
	assert.equal(result.ok, true);
	assert.equal(result.doc.currency, 'USD');
	assert.equal(result.doc.unit, PRICES_UNIT);
	assert.equal(result.doc.models['p\u0000m'].default.input, 1);
	assert.equal(result.doc.models['p\u0000m'].periods[0].start, '09:00');
});

test('an absent or unsupported currency falls back to the default', () => {
	assert.equal(normalizeDocument(body({})).doc.currency, DEFAULT_CURRENCY);
	assert.equal(normalizeDocument(body({}, { currency: 'EUR' })).doc.currency, DEFAULT_CURRENCY);
	assert.equal(normalizeDocument(body({}, { currency: 'usd' })).doc.currency, 'USD');
});

test('overlapping periods are refused with the pair of indexes', () => {
	const result = normalizeDocument(body({
		'p\u0000m': {
			periods: [
				{ id: 'a', days: [], allDay: false, start: '09:00', end: '18:00', input: 1 },
				{ id: 'b', days: [], allDay: false, start: '17:00', end: '20:00', input: 1 },
			],
		},
	}));
	assert.equal(result.ok, false);
	assert.equal(result.error, 'overlap');
	assert.deepEqual(result.detail.periods, [0, 1]);
});

test('a bad clock, a bad rate and a bad day list are refused separately', () => {
	assert.equal(normalizeDocument(body({ k: { periods: [{ start: '9', end: '18:00' }] } })).error, 'invalid-start');
	assert.equal(normalizeDocument(body({ k: { periods: [{ start: '09:00', end: '09:00' }] } })).error, 'empty-window');
	assert.equal(normalizeDocument(body({ k: { default: { input: -1 } } })).error, 'invalid-rates');
	assert.equal(normalizeDocument(body({ k: { periods: [{ days: [7] }] } })).error, 'invalid-days');
	assert.equal(normalizeDocument({ models: [] }).ok, true, 'an empty/absent map is legal');
	assert.equal(normalizeDocument(null).error, 'invalid-document');
});

test('rates are clamped to six decimals and empty inputs become zero', () => {
	const result = normalizeDocument(body({ k: { default: { input: '1.23456789', output: '', cacheRead: null } } }));
	assert.equal(result.ok, true);
	assert.equal(result.doc.models.k.default.input, 1.234568);
	assert.equal(result.doc.models.k.default.output, 0);
	assert.equal(result.doc.models.k.default.cacheRead, 0);
});

test('an empty document matches the served default', () => {
	assert.deepEqual(emptyDocument(), {
		version: PRICES_VERSION,
		currency: DEFAULT_CURRENCY,
		unit: PRICES_UNIT,
		models: {},
	});
});

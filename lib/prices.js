/**
 * Price document: storage, normalization and schedule validation.
 *
 * Prices are per one million tokens, in the document's currency. A model
 * carries any number of named periods; a period selects weekdays and a time
 * window, which is how peak / off-peak (and weekday-only) pricing is expressed.
 * Cache writes are neither priced nor stored. History is priced by matching
 * every usage bucket's hour-of-week slot against these periods, so editing a
 * schedule reprices past traffic without rewriting the session logs.
 *
 * A model's legacy `default` field is accepted only for document
 * compatibility: its numeric shape is validated and then normalized to zero.
 * Hours no period covers are free; there is no fallback rate.
 *
 * The schedule vocabulary itself (`parseClock`, `headInterval`,
 * `tailInterval`, `periodCovers`, `findOverlap`) lives in `schedule.js` and is
 * shared with the browser half — this module only owns the document.
 *
 * @module dsh-usage-quota/prices
 */

import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { pricesFile, storageDirectory } from './paths.js';
import { formatClock, findOverlap, parseClock } from './schedule.js';
import {
	DEFAULT_CURRENCY,
	PRICES_UNIT,
	PRICES_VERSION,
	normalizeCurrency,
} from './shared.js';

/** Model entries accepted in one document. */
const MAX_MODELS = 200;

/** Periods accepted per model. */
const MAX_PERIODS = 12;

/** Largest accepted rate (currency units per million tokens). */
const MAX_RATE = 1_000_000;

/** Legacy field value after normalization: uncovered hours are never billed by default. */
const ZERO_DEFAULT = Object.freeze({ input: 0, output: 0, cacheRead: 0 });

/** One serialization queue per price file path, shared across store instances. */
const saveQueues = new Map();

/**
 * Run one save after every earlier save for the same path has settled.
 * @param path - absolute price document path.
 * @param work - async operation to serialize.
 * @returns the operation's own result or rejection.
 */
function enqueueSave(path, work) {
	const previous = saveQueues.get(path) ?? Promise.resolve();
	const run = previous.catch(() => {}).then(work);
	const tail = run.catch(() => {});
	saveQueues.set(path, tail);
	void tail.then(() => {
		if (saveQueues.get(path) === tail) saveQueues.delete(path);
	});
	return run;
}

/** @returns an empty price document. */
export function emptyDocument() {
	return { version: PRICES_VERSION, currency: DEFAULT_CURRENCY, unit: PRICES_UNIT, models: {} };
}

/**
 * Normalize one rate record.
 * @param value - candidate rates.
 * @returns `{ ok: true, rates }` or `{ ok: false }`.
 */
function normalizeRates(value) {
	const source = value !== null && typeof value === 'object' ? value : {};
	const rates = {};
	for (const field of ['input', 'output', 'cacheRead']) {
		const raw = source[field];
		if (raw === undefined || raw === null || raw === '') {
			rates[field] = 0;
			continue;
		}
		const numeric = typeof raw === 'number' ? raw : Number(String(raw).trim());
		if (!Number.isFinite(numeric) || numeric < 0 || numeric > MAX_RATE) return { ok: false };
		rates[field] = Math.round(numeric * 1e6) / 1e6;
	}
	return { ok: true, rates };
}

/**
 * Normalize a weekday list; an empty list means "every day".
 * @param value - candidate array.
 * @returns `{ ok: true, days }` or `{ ok: false }`.
 */
function normalizeDays(value) {
	if (value === undefined || value === null) return { ok: true, days: [] };
	if (!Array.isArray(value)) return { ok: false };
	const days = [];
	for (const entry of value) {
		const numeric = typeof entry === 'number' ? entry : Number(String(entry).trim());
		if (!Number.isInteger(numeric) || numeric < 0 || numeric > 6) return { ok: false };
		if (!days.includes(numeric)) days.push(numeric);
	}
	days.sort((left, right) => left - right);
	return { ok: true, days };
}

/**
 * Normalize one period.
 * @param value - candidate period.
 * @param index - position, used for a generated id and for error details.
 * @returns `{ ok: true, period }` or `{ ok: false, error, detail }`.
 */
function normalizePeriod(value, index) {
	if (value === null || typeof value !== 'object') return { ok: false, error: 'invalid-period', detail: { index } };
	const daysResult = normalizeDays(value.days);
	if (!daysResult.ok) return { ok: false, error: 'invalid-days', detail: { index } };
	const ratesResult = normalizeRates(value);
	if (!ratesResult.ok) return { ok: false, error: 'invalid-rates', detail: { index } };
	const allDay = value.allDay === true;
	let start = '00:00';
	let end = '24:00';
	if (!allDay) {
		const startMinutes = parseClock(value.start);
		const endMinutes = parseClock(value.end);
		if (startMinutes === null) return { ok: false, error: 'invalid-start', detail: { index } };
		if (endMinutes === null) return { ok: false, error: 'invalid-end', detail: { index } };
		if (startMinutes === endMinutes) return { ok: false, error: 'empty-window', detail: { index } };
		start = formatClock(startMinutes);
		end = formatClock(endMinutes);
	}
	const label = typeof value.label === 'string' ? value.label.trim().slice(0, 40) : '';
	const id = typeof value.id === 'string' && /^[\w.-]{1,32}$/.test(value.id) ? value.id : `p${index + 1}`;
	return {
		ok: true,
		period: {
			id,
			label,
			days: daysResult.days,
			allDay,
			start,
			end,
			...ratesResult.rates,
		},
	};
}

/**
 * Normalize and validate a submitted price document.
 *
 * An unsupported currency is clamped to the default rather than rejected: the
 * point of the field is to keep the rates the user typed, and a document that
 * names a currency this build cannot render must still load instead of blanking
 * the whole price table.
 * @param value - parsed request body.
 * @returns `{ ok: true, doc }` or `{ ok: false, error, detail }`.
 */
export function normalizeDocument(value) {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) {
		return { ok: false, error: 'invalid-document' };
	}
	const source = value.models !== null && typeof value.models === 'object' && !Array.isArray(value.models)
		? value.models
		: {};
	const keys = Object.keys(source);
	if (keys.length > MAX_MODELS) return { ok: false, error: 'too-many-models', detail: { limit: MAX_MODELS } };
	const models = {};
	for (const key of keys) {
		if (typeof key !== 'string' || key.length === 0 || key.length > 200) {
			return { ok: false, error: 'invalid-key' };
		}
		const entry = source[key];
		if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
			return { ok: false, error: 'invalid-model', detail: { key } };
		}
		const defaultResult = normalizeRates(entry.default);
		if (!defaultResult.ok) return { ok: false, error: 'invalid-rates', detail: { key, field: 'default' } };
		const rawPeriods = Array.isArray(entry.periods) ? entry.periods : [];
		if (rawPeriods.length > MAX_PERIODS) return { ok: false, error: 'too-many-periods', detail: { key, limit: MAX_PERIODS } };
		const periods = [];
		for (let index = 0; index < rawPeriods.length; index += 1) {
			const result = normalizePeriod(rawPeriods[index], index);
			if (!result.ok) return { ok: false, error: result.error, detail: { key, ...result.detail } };
			periods.push(result.period);
		}
		const overlap = findOverlap(periods);
		if (overlap !== null) return { ok: false, error: 'overlap', detail: { key, periods: overlap } };
		models[key] = {
			...(typeof entry.label === 'string' && entry.label.trim() !== '' ? { label: entry.label.trim().slice(0, 80) } : {}),
			// `default` is retained so pre-v2 documents still load, but its value
			// is always zero: uncovered hours are not billed.
			default: { ...ZERO_DEFAULT },
			periods,
		};
	}
	const declared = normalizeCurrency(value.currency);
	return {
		ok: true,
		doc: {
			version: PRICES_VERSION,
			currency: declared === '' ? DEFAULT_CURRENCY : declared,
			unit: PRICES_UNIT,
			models,
		},
	};
}

/**
 * Price document store bound to one plugin apply.
 * @param ctx - plugin context, for logging only.
 * @returns `{ load, save, path }`.
 */
export function createPricesStore(ctx) {
	const path = pricesFile();
	let cached = null;

	/**
	 * Read and validate the on-disk document.
	 *
	 * Only ENOENT means "no price table yet". A read, parse or validation
	 * failure returns `{ ok:false, error:'prices-unreadable' }` and is not
	 * cached, so a later call can recover after the file is repaired.
	 * @param options - `{ fresh }` bypasses the mtime cache for a save check.
	 * @returns `{ ok:true, doc }` or `{ ok:false, error:'prices-unreadable' }`.
	 */
	async function readDocument(options) {
		const fresh = options?.fresh === true;
		let info;
		try {
			info = await stat(path);
		} catch (error) {
			if (error?.code === 'ENOENT') {
				cached = null;
				return { ok: true, doc: emptyDocument() };
			}
			ctx.logger?.warn?.(`usage-quota: reading prices failed (${error instanceof Error ? error.message : String(error)})`);
			cached = null;
			return { ok: false, error: 'prices-unreadable' };
		}
		if (!fresh && cached !== null && cached.mtimeMs === info.mtimeMs) return { ok: true, doc: cached.doc };
		let text;
		try {
			text = await readFile(path, 'utf8');
		} catch (error) {
			if (error?.code === 'ENOENT') {
				cached = null;
				return { ok: true, doc: emptyDocument() };
			}
			ctx.logger?.warn?.(`usage-quota: reading prices failed (${error instanceof Error ? error.message : String(error)})`);
			cached = null;
			return { ok: false, error: 'prices-unreadable' };
		}
		let parsed;
		try {
			parsed = JSON.parse(text);
		} catch (error) {
			ctx.logger?.warn?.(`usage-quota: parsing prices failed (${error instanceof Error ? error.message : String(error)})`);
			cached = null;
			return { ok: false, error: 'prices-unreadable' };
		}
		const result = normalizeDocument(parsed);
		if (!result.ok) {
			ctx.logger?.warn?.(`usage-quota: price document rejected (${result.error}); refusing to replace it with an empty table`);
			cached = null;
			return { ok: false, error: 'prices-unreadable' };
		}
		cached = { mtimeMs: info.mtimeMs, doc: result.doc };
		return { ok: true, doc: result.doc };
	}

	/**
	 * Read the document, reusing the parsed copy while its mtime holds.
	 * @returns `{ ok:true, doc }` or `{ ok:false, error:'prices-unreadable' }`.
	 */
	async function load() {
		return readDocument();
	}

	/**
	 * Validate and persist one document with a unique temp file and an atomic
	 * rename. Saves for one price path run in submission order. Before writing,
	 * the current on-disk document must be absent or valid; a corrupt or
	 * unreadable original is never replaced.
	 * @param value - parsed request body.
	 * @returns `{ ok:true, doc }`, `{ ok:false, error:'prices-unreadable' }` or a
	 * validation `{ ok:false, error, detail }`.
	 */
	async function save(value) {
		const normalized = normalizeDocument(value);
		if (!normalized.ok) return normalized;
		return enqueueSave(path, async () => {
			// Always inspect the real file here: saving over a document that
			// failed to parse or read would destroy the user's only price copy.
			const existing = await readDocument({ fresh: true });
			if (!existing.ok) return { ok: false, error: 'prices-unreadable' };
			await mkdir(storageDirectory(), { recursive: true });
			const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
			try {
				await writeFile(temporary, `${JSON.stringify(normalized.doc, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
				await rename(temporary, path);
			} catch (error) {
				try {
					await unlink(temporary);
				} catch {
					// A write that never created the temp file has nothing to clean.
				}
				throw error;
			}
			try {
				const info = await stat(path);
				cached = { mtimeMs: info.mtimeMs, doc: normalized.doc };
			} catch {
				// The rename already succeeded; a failed stat only costs one
				// future reread, not the save result.
				cached = null;
			}
			return { ok: true, doc: normalized.doc };
		});
	}

	return { load, save, path };
}

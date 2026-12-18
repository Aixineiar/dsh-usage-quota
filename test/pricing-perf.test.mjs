/**
 * Performance and correctness regression for `deriveUsage` (D9-#4).
 *
 * The load mirrors the audit probe: 4000 sessions × 2 models × 24 bands at
 * 2, 6 and 12 price periods per day. The optimized path precomputes 168 slot
 * rates per price entry and then prices each band with three multiplications,
 * so its cost is virtually independent of the period count. Budgets are loose
 * by design (≈3–6× the measured median on the development machine) and can be
 * overridden for slow CI with `DSH_PRICING_PERF_BUDGET_MS`.
 */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { deriveUsage } from '../client/src/usage-core.js';
import { pricingCacheStats, rateNumber, rateFor } from '../client/src/pricing-core.js';

const SESSION_COUNT = 4000;
const DEFAULT_BUDGET_MS = { 2: 50, 6: 70, 12: 90 };
const OVERRIDE_BUDGET_MS = Number(process.env.DSH_PRICING_PERF_BUDGET_MS);
const RUNS = 7;

function periodsFor(count) {
	const width = 24 / count;
	const periods = [];
	for (let index = 0; index < count; index += 1) {
		const start = index * width;
		const end = (index + 1) * width;
		const clock = hour => `${String(hour).padStart(2, '0')}:00`;
		periods.push({
			id: `p${index}`,
			label: `p${index}`,
			days: [],
			allDay: false,
			start: clock(start),
			end: end === 24 ? '24:00' : clock(end),
			input: 1 + index * 0.25,
			output: 2 + index * 0.5,
			cacheRead: 0.5 + index * 0.1,
		});
	}
	return periods;
}

/** Build a realistic snapshot + price document with full band coverage. */
function makeFixture(periodCount, sessions = SESSION_COUNT) {
	const models = [0, 1].map(rank => ({
		key: `prov\u0000m${rank}`,
		provider: 'prov',
		model: `m${rank}`,
		uncachedInput: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		total: 0,
		requests: 0,
		sessions: 0,
		days: {},
	}));
	const bandsFor = rank => {
		const map = {};
		for (let hour = 0; hour < 24; hour += 1) {
			// Monday (weekday 1) hours 0..23 — one band per hour.
			map[24 + hour] = [
				1000 * (hour + 1) * (rank + 1),
				500 * (hour + 1) * (rank + 1),
				2000 * (hour + 1),
				0,
			];
		}
		return map;
	};
	const baseBands = [bandsFor(0), bandsFor(1)];
	const baseTotals = baseBands.map(bands => {
		let uncachedInput = 0;
		let output = 0;
		let cacheRead = 0;
		for (const slot of Object.keys(bands)) {
			uncachedInput += bands[slot][0];
			output += bands[slot][1];
			cacheRead += bands[slot][2];
		}
		return { uncachedInput, output, cacheRead, total: uncachedInput + output + cacheRead };
	});
	const rows = [];
	for (let index = 0; index < sessions; index += 1) {
		const sessionModels = [0, 1].map(rank => {
			const totals = baseTotals[rank];
			const model = models[rank];
			model.uncachedInput += totals.uncachedInput;
			model.output += totals.output;
			model.cacheRead += totals.cacheRead;
			model.total += totals.total;
			model.requests += 1;
			model.sessions += 1;
			return {
				key: model.key,
				provider: 'prov',
				model: model.model,
				uncachedInput: totals.uncachedInput,
				output: totals.output,
				cacheRead: totals.cacheRead,
				cacheWrite: 0,
				total: totals.total,
				requests: 1,
				bands: baseBands[rank],
			};
		});
		rows.push({
			sessionId: `s${index}`,
			title: `session ${index}`,
			updatedAt: index,
			total: sessionModels[0].total + sessionModels[1].total,
			requests: 2,
			models: sessionModels,
		});
	}
	const snapshot = {
		ok: true,
		generatedAt: 1,
		partial: false,
		bandsDropped: false,
		archived: true,
		timezone: { name: 'UTC', offsetMinutes: 0 },
		totals: {
			uncachedInput: models[0].uncachedInput + models[1].uncachedInput,
			output: models[0].output + models[1].output,
			cacheRead: models[0].cacheRead + models[1].cacheRead,
			cacheWrite: 0,
			total: models[0].total + models[1].total,
			requests: sessions * 2,
			sessions,
			models: 2,
		},
		models,
		sessions: rows,
		days: [],
	};
	const doc = {
		version: 2,
		currency: 'CNY',
		unit: 'per-1M-tokens',
		models: {
			'prov\u0000m0': { default: { input: 0, output: 0, cacheRead: 0 }, periods: periodsFor(periodCount) },
			'prov\u0000m1': { default: { input: 0, output: 0, cacheRead: 0 }, periods: periodsFor(periodCount) },
		},
	};
	return { snapshot, doc };
}

/** Straightforward per-band × period reference without slot precomputation. */
function referenceMoney(snapshot, doc) {
	let total = 0;
	for (const session of snapshot.sessions) {
		for (const model of session.models) {
			const rules = doc.models[model.key];
			for (const slot of Object.keys(model.bands)) {
				const index = Number(slot);
				const rate = rateFor(rules, Math.floor(index / 24), index % 24);
				const value = model.bands[slot];
				total += (
					value[0] * rateNumber(rate, 'input')
					+ value[1] * rateNumber(rate, 'output')
					+ value[2] * rateNumber(rate, 'cacheRead')
				) / 1e6;
			}
		}
	}
	return total;
}

function median(values) {
	const sorted = values.slice().sort((left, right) => left - right);
	return sorted[Math.floor(sorted.length / 2)];
}

for (const periodCount of [2, 6, 12]) {
	test(`D9-#4: 4000 sessions × 2 models × 24 bands at ${periodCount} periods stays correct and inside the budget`, () => {
		const { snapshot, doc } = makeFixture(periodCount);
		const expected = referenceMoney(snapshot, doc);
		assert.ok(expected > 0);
		const timings = [];
		let derived = null;
		for (let run = 0; run < RUNS; run += 1) {
			const before = pricingCacheStats();
			const started = performance.now();
			derived = deriveUsage(snapshot, doc);
			const elapsed = performance.now() - started;
			const after = pricingCacheStats();
			if (run === 0) {
				// One slot table per model entry: the first call builds two tables,
				// never one per band or per session.
				assert.equal(after.builds - before.builds, 2, 'one slot-rate table per distinct price entry');
				assert.ok(after.hits - before.hits >= 8000, 'every session × model reuses the cached slot table');
			} else {
				assert.equal(after.builds - before.builds, 0, 'warm runs rebuild no slot tables');
				timings.push(elapsed);
			}
		}
		// Correctness: aggregation equals the independent per-band × period sum.
		assert.equal(derived.models.length, 2);
		assert.equal(derived.sessions.length, SESSION_COUNT);
		assert.ok(Math.abs(derived.money - expected) <= 1e-9 * Math.max(1, expected), `derived ${derived.money} vs reference ${expected}`);
		assert.equal(derived.priced, 2);
		for (const row of derived.models) assert.equal(row.exact, true, 'full band coverage is exact');
		for (const row of derived.sessions) assert.equal(row.exact, true);
		const sessionSum = derived.sessions.reduce((sum, row) => sum + row.money, 0);
		assert.ok(Math.abs(sessionSum - derived.money) <= 1e-9 * Math.max(1, derived.money), 'session rows add up to the model total');
		// Loose wall-clock budget: the optimized path runs far below the old
		// per-band × period cost on the same machine. Override for slow CI.
		const budget = Number.isFinite(OVERRIDE_BUDGET_MS) && OVERRIDE_BUDGET_MS > 0
			? OVERRIDE_BUDGET_MS
			: DEFAULT_BUDGET_MS[periodCount];
		const observed = median(timings);
		assert.ok(observed <= budget, `median ${observed.toFixed(1)}ms exceeds budget ${budget}ms (DSH_PRICING_PERF_BUDGET_MS overrides)`);
	});
}

test('D9-#4: slot precomputation keeps a 12-period derivation close to a 2-period one', () => {
	const small = makeFixture(2, 1200);
	const large = makeFixture(12, 1200);
	const timeOf = fixture => {
		deriveUsage(fixture.snapshot, fixture.doc); // warm the slot cache
		const samples = [];
		for (let run = 0; run < 5; run += 1) {
			const started = performance.now();
			deriveUsage(fixture.snapshot, fixture.doc);
			samples.push(performance.now() - started);
		}
		return median(samples);
	};
	const two = timeOf(small);
	const twelve = timeOf(large);
	// Slot lookup is O(1) per band, so 12 periods must not cost 6× as much as 2:
	// allow generous noise (2.5×) while rejecting per-band period scans (≈6×).
	assert.ok(twelve <= Math.max(two * 2.5, two + 8), `12 periods ${twelve.toFixed(1)}ms vs 2 periods ${two.toFixed(1)}ms`);
});

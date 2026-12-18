/**
 * Client-side performance and payload budgets (D12-#2 / TK-49, client half).
 *
 * These are deliberately loose, environment-independent ceilings: generated
 * bundle/locale size, the cost of loading the bundle through the host loader,
 * the serialized size of a realistic 400-session snapshot with band detail and
 * the time `deriveUsage` takes on it. Every budget can be raised for unusually
 * slow CI through the named environment variable; the defaults catch order-of-
 * magnitude regressions without introducing timing flakiness.
 */
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import vm from 'node:vm';
import { deriveUsage } from '../client/src/usage-core.js';

const ROOT = new URL('..', import.meta.url);

function budget(name, fallback) {
	const raw = process.env[name];
	const value = Number(raw);
	return raw !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

const BUNDLE_BUDGET = budget('DSH_CLIENT_BUNDLE_BUDGET_BYTES', 256 * 1024);
const LOAD_BUDGET = budget('DSH_CLIENT_LOAD_BUDGET_MS', 500);
const PAYLOAD_BUDGET = budget('DSH_CLIENT_PAYLOAD_BUDGET_BYTES', 2_000_000);
const DERIVE_BUDGET = budget('DSH_CLIENT_DERIVE_BUDGET_MS', 60);

function median(values) {
	const sorted = values.slice().sort((left, right) => left - right);
	return sorted[Math.floor(sorted.length / 2)];
}

test('the generated client bundle and locale files stay inside the size budget', async () => {
	const bundle = await stat(new URL('client.js', ROOT));
	const zh = await stat(new URL('locale/zh.json', ROOT));
	const en = await stat(new URL('locale/en.json', ROOT));
	const total = bundle.size + zh.size + en.size;
	assert.ok(bundle.size <= BUNDLE_BUDGET, `client.js is ${bundle.size}B, budget ${BUNDLE_BUDGET}B (DSH_CLIENT_BUNDLE_BUDGET_BYTES overrides)`);
	assert.ok(zh.size <= 2048, `locale/zh.json is ${zh.size}B`);
	assert.ok(en.size <= 2048, `locale/en.json is ${en.size}B`);
	assert.ok(total <= BUNDLE_BUDGET + 4096, `client payload ${total}B`);
});

test('the bundle loads through the host loader inside the load budget', async () => {
	const code = await readFile('client.js', 'utf8');
	const timings = [];
	let definition = null;
	for (let run = 0; run < 3; run += 1) {
		definition = null;
		const sandbox = {
			window: { __ModuleLoader__: { load(value) { definition = value; } } },
			console,
		};
		vm.createContext(sandbox);
		const started = performance.now();
		new vm.Script(code, { filename: 'client.js' }).runInContext(sandbox);
		timings.push(performance.now() - started);
	}
	assert.equal(definition.id, '@aixineiar/dsh-usage-quota');
	assert.equal(typeof definition.factory, 'function');
	const observed = median(timings);
	assert.ok(observed <= LOAD_BUDGET, `bundle load median ${observed.toFixed(1)}ms exceeds ${LOAD_BUDGET}ms (DSH_CLIENT_LOAD_BUDGET_MS overrides)`);
});

/**
 * A realistic first-screen snapshot: 400 sessions × 2 models × 24 bands, with
 * per-model 30-day maps. Session rows carry no `days` field (the client never
 * reads one; daily data lives on the snapshot and per-model maps).
 */
function scaledSnapshot() {
	const models = [0, 1].map(rank => ({
		key: `prov\u0000model-${rank}`,
		provider: 'prov',
		model: `model-${rank}`,
		uncachedInput: 0,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		total: 0,
		requests: 0,
		sessions: 0,
		lastAt: 0,
		days: {},
	}));
	const bandsFor = rank => {
		const bands = {};
		for (let hour = 0; hour < 24; hour += 1) {
			bands[24 + hour] = [1200 * (hour + 1) * (rank + 1), 600 * (hour + 1), 2400 * (hour + 1), 100];
		}
		return bands;
	};
	const baseBands = [bandsFor(0), bandsFor(1)];
	const sessions = [];
	for (let index = 0; index < 400; index += 1) {
		const sessionModels = [0, 1].map(rank => {
			const bands = baseBands[rank];
			let uncachedInput = 0;
			let output = 0;
			let cacheRead = 0;
			let cacheWrite = 0;
			for (const slot of Object.keys(bands)) {
				uncachedInput += bands[slot][0];
				output += bands[slot][1];
				cacheRead += bands[slot][2];
				cacheWrite += bands[slot][3];
			}
			const total = uncachedInput + output + cacheRead + cacheWrite;
			const model = models[rank];
			model.uncachedInput += uncachedInput;
			model.output += output;
			model.cacheRead += cacheRead;
			model.cacheWrite += cacheWrite;
			model.total += total;
			model.requests += 2;
			model.sessions += 1;
			model.lastAt = Math.max(model.lastAt, index);
			for (let day = 1; day <= 30; day += 1) {
				const key = `2026-11-${String(day).padStart(2, '0')}`;
				model.days[key] = (model.days[key] || 0) + Math.round(total / 30);
			}
			return {
				key: model.key,
				provider: 'prov',
				model: model.model,
				uncachedInput,
				output,
				cacheRead,
				cacheWrite,
				total,
				requests: 2,
				days: undefined,
				bands,
			};
		});
		for (const model of sessionModels) delete model.days;
		sessions.push({
			sessionId: `session-${String(index).padStart(3, '0')}`,
			title: `Synthetic session ${index}`,
			cwd: '/workspace/example',
			createdAt: 1_700_000_000_000 + index * 1000,
			updatedAt: 1_700_100_000_000 + index * 1000,
			origin: 'main',
			live: index < 5,
			archived: false,
			deleted: false,
			total: sessionModels[0].total + sessionModels[1].total,
			requests: 4,
			models: sessionModels,
		});
	}
	const totals = {
		uncachedInput: models[0].uncachedInput + models[1].uncachedInput,
		output: models[0].output + models[1].output,
		cacheRead: models[0].cacheRead + models[1].cacheRead,
		cacheWrite: models[0].cacheWrite + models[1].cacheWrite,
		total: models[0].total + models[1].total,
		requests: 800,
		sessions: 400,
		models: 2,
	};
	const snapshot = {
		ok: true,
		generatedAt: 1_700_100_000_000,
		partial: false,
		bandsDropped: false,
		archived: true,
		timezone: { name: 'UTC', offsetMinutes: 0 },
		totals,
		models,
		sessions,
		days: Array.from({ length: 30 }, (_, offset) => ({ day: `2026-11-${String(offset + 1).padStart(2, '0')}`, total: Math.round(totals.total / 30) })),
	};
	return snapshot;
}

function midpointPeriods() {
	return [
		{ id: 'p0', label: 'peak', days: [1, 2, 3, 4, 5], allDay: false, start: '09:00', end: '18:00', input: 2, output: 4, cacheRead: 0.5 },
		{ id: 'p1', label: 'off', days: [], allDay: false, start: '18:00', end: '09:00', input: 1, output: 2, cacheRead: 0.25 },
	];
}

test('a 400-session snapshot with bands and 30-day maps fits the payload budget and derives inside the budget', () => {
	const snapshot = scaledSnapshot();
	const json = JSON.stringify(snapshot);
	assert.ok(json.length <= PAYLOAD_BUDGET, `snapshot payload is ${json.length}B, budget ${PAYLOAD_BUDGET}B (DSH_CLIENT_PAYLOAD_BUDGET_BYTES overrides)`);
	// The client parses the wire snapshot before deriving; derive on the parsed value.
	const parsed = JSON.parse(json);
	assert.equal(parsed.sessions.length, 400);
	assert.equal(parsed.models.length, 2);
	for (const session of parsed.sessions) {
		assert.equal(Object.prototype.hasOwnProperty.call(session, 'days'), false, 'session rows carry no redundant days field');
		for (const model of session.models) assert.equal(typeof model.bands, 'object');
	}
	const doc = {
		version: 2,
		currency: 'CNY',
		unit: 'per-1M-tokens',
		models: {
			'prov\u0000model-0': { default: { input: 0, output: 0, cacheRead: 0 }, periods: midpointPeriods() },
			'prov\u0000model-1': { default: { input: 0, output: 0, cacheRead: 0 }, periods: midpointPeriods() },
		},
	};
	deriveUsage(parsed, doc); // warm the slot-rate cache
	const samples = [];
	let derived = null;
	for (let run = 0; run < 7; run += 1) {
		const started = performance.now();
		derived = deriveUsage(parsed, doc);
		samples.push(performance.now() - started);
	}
	assert.equal(derived.priced, 2);
	assert.equal(derived.sessions.length, 400);
	// Every token sits in covered hours of Monday, so band pricing is exact;
	// cache writes are counted in totals but never priced.
	assert.equal(derived.partialMoney, false);
	for (const row of derived.models) assert.equal(row.exact, true);
	assert.ok(derived.money > 0);
	const observed = median(samples);
	assert.ok(observed <= DERIVE_BUDGET, `derive median ${observed.toFixed(1)}ms exceeds ${DERIVE_BUDGET}ms (DSH_CLIENT_DERIVE_BUDGET_MS overrides)`);
});

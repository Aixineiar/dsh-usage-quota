/**
 * `usageQuotaByModel` fold semantics.
 *
 * The unit is the only source of every number the page shows, so the
 * replacement rules matter more than anything else here: a durable Assistant
 * settlement and its streamed attempt share one (turn, step) slot, and a retry
 * closes that slot. Getting this wrong corrupts history silently.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { usageQuotaProjectionDefinition } from '../lib/projection.js';
import { PROJECTION_KEY } from '../lib/shared.js';

/** @returns a definition plus a folder that feeds events in order. */
function unit() {
	const definition = usageQuotaProjectionDefinition();
	let state = definition.init({ id: 's1', createdAt: 1_700_000_000_000, cwd: '/tmp/project' });
	return {
		definition,
		get state() {
			return state;
		},
		get view() {
			return definition.wire.view(state);
		},
		feed(...events) {
			for (const event of events) state = definition.apply(state, event);
		},
	};
}

const T0 = new Date(2026, 10, 13, 10, 0).getTime(); // Friday 10:00 local

/** @param usage - provider usage record. @returns an attempt event. */
function attempt(turn, step, usage, time = T0) {
	return {
		type: 'assistant/attempt',
		time,
		data: { turn, step, stream: [{ type: 'chunk', chunk: { type: 'usage', usage } }] },
	};
}

/** @param usage - provider usage record. @returns a settled message event. */
function message(turn, step, usage, time = T0, source = { provider: 'p1', model: 'm1' }) {
	return { type: 'assistant/message', time, data: { turn, step, message: { source }, usage } };
}

test('the projection is keyed and versioned', () => {
	const { definition } = unit();
	assert.equal(definition.key, PROJECTION_KEY);
	assert.equal(definition.stateVersion, 3);
	assert.equal(definition.wire.summary, false);
});

test('a streamed attempt and its settlement share one replacement slot', () => {
	const folded = unit();
	folded.feed(attempt(0, 0, { inputTokens: 100, outputTokens: 10, cacheReadTokens: 0 }));
	assert.equal(folded.state.last, null, 'no route is known before a request header, so nothing is folded');
	assert.equal(Object.keys(folded.state.models).length, 0);
	folded.feed(
		{ type: 'request/header', time: T0, data: { header: { config: { provider: 'p1', model: 'm1' } } } },
		attempt(0, 0, { inputTokens: 100, outputTokens: 10, cacheReadTokens: 0 }),
	);
	assert.equal(folded.state.models['p1\u0000m1'].uncachedInput, 100);
	assert.equal(folded.state.models['p1\u0000m1'].total, 110);
	// The durable settlement reports the same tokens: replace, never add.
	folded.feed(message(0, 0, { inputTokens: 100, outputTokens: 10, cacheReadTokens: 0 }));
	assert.equal(folded.state.models['p1\u0000m1'].uncachedInput, 100);
	assert.equal(folded.state.models['p1\u0000m1'].total, 110);
	assert.equal(folded.state.models['p1\u0000m1'].requests, 1);
});

test('a settlement with different tokens replaces the attempt', () => {
	const folded = unit();
	folded.feed(
		{ type: 'request/header', time: T0, data: { header: { config: { provider: 'p1', model: 'm1' } } } },
		attempt(3, 1, { inputTokens: 10, outputTokens: 5 }),
		message(3, 1, { inputTokens: 40, outputTokens: 20 }),
	);
	const entry = folded.state.models['p1\u0000m1'];
	assert.deepEqual([entry.uncachedInput, entry.output, entry.total, entry.requests], [40, 20, 60, 1]);
});

test('a retry closes the replacement slot so the retried attempt adds', () => {
	const folded = unit();
	folded.feed(
		{ type: 'request/header', time: T0, data: { header: { config: { provider: 'p1', model: 'm1' } } } },
		attempt(2, 0, { inputTokens: 10, outputTokens: 1 }),
		{ type: 'llm/retry-started', time: T0, data: { turn: 2, step: 0 } },
	);
	assert.equal(folded.state.last, null);
	folded.feed(attempt(2, 0, { inputTokens: 7, outputTokens: 3 }));
	const entry = folded.state.models['p1\u0000m1'];
	assert.deepEqual([entry.uncachedInput, entry.output, entry.requests], [17, 4, 2]);
});

test('day totals and hour bands follow the event time', () => {
	const folded = unit();
	folded.feed(
		{ type: 'request/header', time: T0, data: { header: { config: { provider: 'p1', model: 'm1' } } } },
		message(0, 0, { inputTokens: 100, outputTokens: 20, cacheReadTokens: 5 }),
	);
	const entry = folded.state.models['p1\u0000m1'];
	assert.deepEqual(entry.days, { '2026-11-13': 125 });
	// Friday 10:00 is slot 5*24+10.
	assert.deepEqual(entry.bands['130'], [100, 20, 5, 0]);
	const view = folded.definition.wire.view(folded.state);
	assert.equal(view.days['2026-11-13'], 125);
	assert.equal(view.last, undefined, 'the replacement slot never leaves the host');
});

test('a settlement replaces on the previous day without leaving a ghost bucket', () => {
	const folded = unit();
	const before = new Date(2026, 10, 13, 23, 50).getTime();
	const after = new Date(2026, 10, 14, 0, 10).getTime();
	folded.feed(
		{ type: 'request/header', time: before, data: { header: { config: { provider: 'p1', model: 'm1' } } } },
		attempt(0, 0, { inputTokens: 10 }, before),
		message(0, 0, { inputTokens: 10 }, after),
	);
	const entry = folded.state.models['p1\u0000m1'];
	assert.deepEqual(entry.days, { '2026-11-14': 10 });
	// Saturday 00:00 is slot 6*24+0 = 144, and the Friday bucket is gone.
	assert.deepEqual(Object.keys(entry.bands), ['144']);
});

test('a settlement prefers its own message source over the request header', () => {
	const folded = unit();
	folded.feed(
		{ type: 'request/header', time: T0, data: { header: { config: { provider: 'p1', model: 'm1' } } } },
		message(0, 0, { inputTokens: 5 }, T0, { provider: 'p2', model: 'm2' }),
	);
	assert.equal(folded.state.models['p1\u0000m1'], undefined);
	assert.equal(folded.state.models['p2\u0000m2'].uncachedInput, 5);
});

test('ignored events return the same state reference', () => {
	const folded = unit();
	const before = folded.state;
	folded.feed(
		{ type: 'something/else', time: T0, data: {} },
		{ type: 'assistant/attempt', time: T0, data: { turn: 0, step: 0, stream: [] } },
	);
	assert.equal(folded.state, before);
});

test('a forked session ignores its inherited prefix', () => {
	const definition = usageQuotaProjectionDefinition();
	let state = definition.init({ id: 'child', createdAt: 1_700_000_000_000 }, 4);
	const before = state;
	state = definition.apply(state, {
		type: 'assistant/message',
		seq: 2,
		time: T0,
		data: { turn: 0, step: 0, message: { source: { provider: 'p1', model: 'm1' } }, usage: { inputTokens: 999, outputTokens: 99 } },
	});
	assert.equal(state, before, 'an inherited event is not folded into the child');
	state = definition.apply(state, {
		type: 'assistant/message',
		seq: 5,
		time: T0,
		data: { turn: 0, step: 0, message: { source: { provider: 'p1', model: 'm1' } }, usage: { inputTokens: 7, outputTokens: 3 } },
	});
	assert.equal(state.models['p1\u0000m1'].total, 10, 'the child counts only its own events');
});

test('the title event trims nothing and null is a legal title', () => {
	const folded = unit();
	folded.feed({ type: 'session/title', time: T0, data: { title: 'hello' } });
	assert.equal(folded.view.title, 'hello');
	folded.feed({ type: 'session/title', time: T0, data: { title: 42 } });
	assert.equal(folded.view.title, null);
});

test('stateSchema rejects a foreign shape and strips unknown fields', () => {
	const { definition } = unit();
	const parsed = definition.stateSchema.parse({
		title: null,
		createdAt: 1,
		cwd: null,
		inheritedEventCount: 0,
		route: null,
		lastAt: 0,
		models: {},
		days: {},
		last: null,
		extra: 'dropped',
	});
	assert.equal(parsed.extra, undefined);
	assert.throws(() => definition.stateSchema.parse({ title: null }), /must be/);
	assert.throws(() => definition.stateSchema.parse(null), /must be/);
});

test('viewSchema enforces that the private slot stays host-side', () => {
	const { definition } = unit();
	assert.throws(() => definition.wire.viewSchema.parse({ last: {} }), /absent/);
});

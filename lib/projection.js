/**
 * `usageQuotaByModel` — the session projection unit behind the usage page.
 *
 * The unit answers three questions from the session log alone:
 *   - how many tokens each (provider, model) route consumed,
 *   - when that consumption happened, at hour-of-week granularity so an
 *     edited peak/off-peak price schedule can be applied to history later,
 *   - what the session is called, so the page never needs a second read.
 *
 * Fold semantics mirror the shipped `tokenUsage` unit: a durable Assistant
 * settlement and its streamed attempt share one (turn, step) replacement slot,
 * and `llm/retry-started` closes that slot so the retried attempt adds instead
 * of replacing.
 *
 * The calendar arithmetic (hour-of-week slot, day key, route key) comes from
 * `schedule.js`, the same module the browser half inlines, so history is
 * bucketed and read with one rule.
 *
 * @module dsh-usage-quota/projection
 */

import { dayOf, routeKeyOf, slotOf } from './schedule.js';
import { PROJECTION_KEY, TOKEN_BUCKETS } from './shared.js';

/**
 * Days of history kept in the per-session day map: one year plus the week
 * alignment the client calendar needs (it starts 364 days back and rewinds to
 * the previous Monday, so the oldest cell can be 370 days old).
 */
export const KEEP_DAYS = 371;

/** @param value - candidate token count. @returns a non-negative integer. */
function count(value) {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Split one provider usage record into the four priced buckets, using the one
 * place that maps the host `TokenUsage` vocabulary onto this bundle's buckets.
 * @param usage - provider-reported usage.
 * @returns `[uncachedInput, output, cacheRead, cacheWrite]`.
 */
function bucketsOf(usage) {
	return TOKEN_BUCKETS.map(bucket => count(usage?.[bucket.field]));
}

/** @param left - first bucket tuple. @param right - second bucket tuple. @returns whether all four match. */
function sameBuckets(left, right) {
	return left[0] === right[0] && left[1] === right[1] && left[2] === right[2] && left[3] === right[3];
}

/**
 * The usage one durable Assistant settlement reports for its attempt.
 * @param event - a session event.
 * @returns the usage record, or undefined.
 */
function usageOf(event) {
	if (event.type === 'assistant/message' && event.data?.usage !== undefined) return event.data.usage;
	if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return undefined;
	const stream = event.data?.stream;
	if (!Array.isArray(stream)) return undefined;
	for (let index = stream.length - 1; index >= 0; index -= 1) {
		const record = stream[index];
		if (record !== null && typeof record === 'object' && record.type === 'chunk'
			&& record.chunk !== null && typeof record.chunk === 'object' && record.chunk.type === 'usage') {
			return record.chunk.usage;
		}
	}
	return undefined;
}

/**
 * The route a sample belongs to: the message source when the settlement has
 * one, otherwise the route of the request header that produced the attempt.
 * @param event - a session event.
 * @param state - current projection state.
 * @returns `{ provider, model, key }`, or undefined when no route is known yet.
 */
function routeOf(event, state) {
	if (event.type === 'assistant/message') {
		const source = event.data?.message?.source;
		const provider = typeof source?.provider === 'string' ? source.provider : '';
		const model = typeof source?.model === 'string' ? source.model : '';
		if (provider !== '' && model !== '') return { provider, model, key: routeKeyOf(provider, model) };
	}
	const route = state.route;
	return route === null ? undefined : { provider: route.provider, model: route.model, key: routeKeyOf(route.provider, route.model) };
}

/**
 * Subtract one day key from a day map, dropping keys that reach zero.
 * @param days - day map.
 * @param day - day key.
 * @param amount - tokens to remove.
 * @returns a new day map.
 */
function subtractDay(days, day, amount) {
	const current = days[day];
	if (current === undefined) return days;
	const next = current - amount;
	if (next > 0) return { ...days, [day]: next };
	const copy = { ...days };
	delete copy[day];
	return copy;
}

/**
 * Add tokens to one day key.
 * @param days - day map.
 * @param day - day key.
 * @param amount - tokens to add.
 * @returns a new day map.
 */
function addDay(days, day, amount) {
	if (amount <= 0) return days;
	return { ...days, [day]: (days[day] ?? 0) + amount };
}

/**
 * Drop day keys older than `KEEP_DAYS` before one reference day.
 * @param days - day map.
 * @param reference - day key the retention window is measured from.
 * @returns a new day map.
 */
function pruneDays(days, reference) {
	const keys = Object.keys(days);
	if (keys.length <= KEEP_DAYS) return days;
	const cutoff = new Date(`${reference}T00:00:00`);
	if (Number.isNaN(cutoff.getTime())) return days;
	cutoff.setDate(cutoff.getDate() - (KEEP_DAYS - 1));
	const floor = dayOf(cutoff.getTime());
	const kept = {};
	let removed = false;
	for (const key of keys) {
		if (key >= floor) kept[key] = days[key];
		else removed = true;
	}
	return removed ? kept : days;
}

/**
 * Apply one signed token delta to one model entry: its totals, its hour-of-week
 * band, and its per-day totals (the line chart on the usage page reads those).
 * @param models - model map.
 * @param route - target route.
 * @param slot - hour-of-week slot.
 * @param day - local day key the delta belongs to.
 * @param buckets - four bucket deltas, already signed.
 * @param requestDelta - signed request-step delta.
 * @param time - event time used for `lastAt` when adding.
 * @returns a new model map.
 */
function applyModelDelta(models, route, slot, day, buckets, requestDelta, time) {
	const current = models[route.key];
	const next = current === undefined
		? {
			provider: route.provider,
			model: route.model,
			uncachedInput: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			total: 0,
			requests: 0,
			lastAt: 0,
			bands: {},
			days: {},
		}
		: { ...current, bands: { ...current.bands }, days: { ...current.days } };
	next.uncachedInput = Math.max(0, next.uncachedInput + buckets[0]);
	next.output = Math.max(0, next.output + buckets[1]);
	next.cacheRead = Math.max(0, next.cacheRead + buckets[2]);
	next.cacheWrite = Math.max(0, next.cacheWrite + buckets[3]);
	next.total = next.uncachedInput + next.output + next.cacheRead + next.cacheWrite;
	next.requests = Math.max(0, next.requests + requestDelta);
	next.lastAt = Math.max(next.lastAt, time);
	const band = next.bands[slot] ?? [0, 0, 0, 0];
	const after = [
		Math.max(0, band[0] + buckets[0]),
		Math.max(0, band[1] + buckets[1]),
		Math.max(0, band[2] + buckets[2]),
		Math.max(0, band[3] + buckets[3]),
	];
	if (after[0] === 0 && after[1] === 0 && after[2] === 0 && after[3] === 0) delete next.bands[slot];
	else next.bands[slot] = after;
	if (typeof day === 'string' && day !== '') {
		const tokenDelta = buckets[0] + buckets[1] + buckets[2] + buckets[3];
		const before = next.days[day] ?? 0;
		const settled = Math.max(0, before + tokenDelta);
		if (settled > 0) next.days[day] = settled;
		else delete next.days[day];
		next.days = pruneDays(next.days, day);
	}
	const copy = { ...models };
	if (next.total === 0 && next.requests === 0
		&& Object.keys(next.bands).length === 0 && Object.keys(next.days).length === 0) {
		delete copy[route.key];
	} else copy[route.key] = next;
	return copy;
}

/**
 * Reject one cached value whose shape this unit does not own any more.
 *
 * The registry calls `stateSchema.parse` inside a `try` and drops the row on a
 * throw, so a real check here is what retires a checkpoint written by an older
 * `stateVersion` instead of folding it forward half-parsed. `zod` is not a
 * dependency of this bundle, so the check is hand-written against the same
 * contract a zod schema would enforce: every known field is validated and
 * normalized, unknown fields are dropped (zod's default `strip`).
 * @param path - dotted location of the value, for the error message.
 * @param expected - what the value should have been.
 * @returns never; always throws.
 */
function shapeError(path, expected) {
	return new TypeError(`usageQuotaByModel: ${path} must be ${expected}`);
}

/** @param value - candidate. @param path - dotted location. @returns the value as a finite, non-negative number. */
function asCount(value, path) {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw shapeError(path, 'a non-negative number');
	return value;
}

/** @param value - candidate. @param path - dotted location. @returns the value as a string. */
function asText(value, path) {
	if (typeof value !== 'string') throw shapeError(path, 'a string');
	return value;
}

/** @param value - candidate. @param path - dotted location. @returns the value as a plain object. */
function asRecord(value, path) {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) throw shapeError(path, 'an object');
	return value;
}

/** @param value - candidate. @param path - dotted location. @returns a validated `{ 'YYYY-MM-DD': tokens }` map. */
function asDayMap(value, path) {
	const source = asRecord(value, path);
	const out = {};
	for (const [day, total] of Object.entries(source)) out[day] = asCount(total, `${path}.${day}`);
	return out;
}

/** @param value - candidate. @param path - dotted location. @returns a validated `{ slot: [u,o,r,w] }` map. */
function asBandMap(value, path) {
	const source = asRecord(value, path);
	const out = {};
	for (const [slot, tuple] of Object.entries(source)) {
		if (!Array.isArray(tuple) || tuple.length !== 4) throw shapeError(`${path}.${slot}`, 'a four-number tuple');
		out[slot] = [
			asCount(tuple[0], `${path}.${slot}[0]`),
			asCount(tuple[1], `${path}.${slot}[1]`),
			asCount(tuple[2], `${path}.${slot}[2]`),
			asCount(tuple[3], `${path}.${slot}[3]`),
		];
	}
	return out;
}

/** @param value - candidate. @param path - dotted location. @returns a validated `{ provider, model }`, or `null`. */
function asRoute(value, path) {
	if (value === null) return null;
	const source = asRecord(value, path);
	return { provider: asText(source.provider, `${path}.provider`), model: asText(source.model, `${path}.model`) };
}

/**
 * Validate one model entry of the projection state.
 * @param value - candidate entry.
 * @param path - dotted location.
 * @returns the normalized entry.
 */
function asModelEntry(value, path) {
	const source = asRecord(value, path);
	return {
		provider: asText(source.provider, `${path}.provider`),
		model: asText(source.model, `${path}.model`),
		uncachedInput: asCount(source.uncachedInput, `${path}.uncachedInput`),
		output: asCount(source.output, `${path}.output`),
		cacheRead: asCount(source.cacheRead, `${path}.cacheRead`),
		cacheWrite: asCount(source.cacheWrite, `${path}.cacheWrite`),
		total: asCount(source.total, `${path}.total`),
		requests: asCount(source.requests, `${path}.requests`),
		lastAt: asCount(source.lastAt, `${path}.lastAt`),
		bands: asBandMap(source.bands, `${path}.bands`),
		days: asDayMap(source.days, `${path}.days`),
	};
}

/**
 * Validate the private replacement slot `apply` keeps for one (turn, step).
 * @param value - candidate value.
 * @returns the normalized slot, or `null`.
 */
function asLast(value) {
	if (value === null) return null;
	const source = asRecord(value, 'last');
	if (!Array.isArray(source.buckets) || source.buckets.length !== 4) throw shapeError('last.buckets', 'a four-number tuple');
	return {
		turn: asCount(source.turn, 'last.turn'),
		step: asCount(source.step, 'last.step'),
		key: asText(source.key, 'last.key'),
		provider: asText(source.provider, 'last.provider'),
		model: asText(source.model, 'last.model'),
		slot: asCount(source.slot, 'last.slot'),
		day: asText(source.day, 'last.day'),
		buckets: [
			asCount(source.buckets[0], 'last.buckets[0]'),
			asCount(source.buckets[1], 'last.buckets[1]'),
			asCount(source.buckets[2], 'last.buckets[2]'),
			asCount(source.buckets[3], 'last.buckets[3]'),
		],
	};
}

/** @param value - candidate. @param path - dotted location. @returns a validated `{ key: entry }` model map. */
function asModelMap(value, path) {
	const source = asRecord(value, path);
	const out = {};
	for (const [key, entry] of Object.entries(source)) out[key] = asModelEntry(entry, `${path}.${key}`);
	return out;
}

/**
 * Structural schema of the stored state, the way a zod object schema behaves:
 * validate, normalize, drop unknown keys, throw on a mismatch.
 */
const STATE_SCHEMA = {
	/** @param value - one cached row value. @returns the normalized state. */
	parse(value) {
		const source = asRecord(value, 'state');
		const title = source.title === null ? null : asText(source.title, 'state.title');
		const cwd = source.cwd === null ? null : asText(source.cwd, 'state.cwd');
		return {
			title,
			createdAt: asCount(source.createdAt, 'state.createdAt'),
			cwd,
			inheritedEventCount: asCount(source.inheritedEventCount, 'state.inheritedEventCount'),
			route: asRoute(source.route, 'state.route'),
			lastAt: asCount(source.lastAt, 'state.lastAt'),
			models: asModelMap(source.models, 'state.models'),
			days: asDayMap(source.days, 'state.days'),
			last: asLast(source.last),
		};
	},
};

/**
 * Structural schema of the client-visible view. The private `last` slot is not
 * part of it: `wire.view` never exposes it and this check enforces that.
 */
const VIEW_SCHEMA = {
	/** @param value - one wire value. @returns the normalized view. */
	parse(value) {
		const source = asRecord(value, 'view');
		if (source.last !== undefined) throw shapeError('view.last', 'absent (the replacement slot is host-internal)');
		const title = source.title === null ? null : asText(source.title, 'view.title');
		const cwd = source.cwd === null ? null : asText(source.cwd, 'view.cwd');
		return {
			title,
			createdAt: asCount(source.createdAt, 'view.createdAt'),
			cwd,
			route: asRoute(source.route, 'view.route'),
			lastAt: asCount(source.lastAt, 'view.lastAt'),
			models: asModelMap(source.models, 'view.models'),
			days: asDayMap(source.days, 'view.days'),
		};
	},
};

/**
 * The projection definition handed to `ctx.sessionProjections.register`.
 * @returns a definition with a client-visible wire view.
 */
export function usageQuotaProjectionDefinition() {
	return {
		key: PROJECTION_KEY,
		// Version 3 adds the fork-inherited prefix marker. A session forked from
		// another one replays its parent's log prefix through `apply`; without the
		// marker the child would count the parent's tokens a second time.
		stateVersion: 3,
		stateSchema: STATE_SCHEMA,
		/**
		 * @param header - immutable session header.
		 * @param inheritedEventCount - exact fork-inherited prefix length.
		 * @returns the initial state.
		 */
		init(header, inheritedEventCount) {
			return {
				title: null,
				createdAt: typeof header?.createdAt === 'number' ? header.createdAt : 0,
				cwd: typeof header?.cwd === 'string' ? header.cwd : null,
				inheritedEventCount: count(inheritedEventCount),
				route: null,
				lastAt: 0,
				models: {},
				days: {},
				last: null,
			};
		},
		/**
		 * Pure fold. Returns the same reference for every event it ignores.
		 * @param state - previous state.
		 * @param event - committed session event.
		 * @returns the next state.
		 */
		apply(state, event) {
			if (event === null || typeof event !== 'object') return state;
			// A forked session inherits its parent's committed prefix. That prefix is
			// already counted on the parent's own row, so the child must start at its
			// own first event.
			if (event.seq < state.inheritedEventCount) return state;
			if (event.type === 'session/title') {
				const title = typeof event.data?.title === 'string' ? event.data.title : null;
				return title === state.title ? state : { ...state, title };
			}
			if (event.type === 'request/header') {
				const config = event.data?.header?.config;
				const provider = typeof config?.provider === 'string' ? config.provider : '';
				const model = typeof config?.model === 'string' ? config.model : '';
				if (provider === '' || model === '') return state;
				const route = state.route;
				if (route !== null && route.provider === provider && route.model === model) return state;
				return { ...state, route: { provider, model } };
			}
			if (event.type === 'llm/retry-started') {
				const last = state.last;
				if (last === null) return state;
				return last.turn === count(event.data?.turn) && last.step === count(event.data?.step)
					? { ...state, last: null }
					: state;
			}
			if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return state;
			const usage = usageOf(event);
			if (usage === undefined) return state;
			const route = routeOf(event, state);
			if (route === undefined) return state;
			const time = typeof event.time === 'number' ? event.time : Date.now();
			const slot = slotOf(time);
			const day = dayOf(time);
			const turn = count(event.data?.turn);
			const step = count(event.data?.step);
			const buckets = bucketsOf(usage);
			const previous = state.last !== null && state.last.turn === turn && state.last.step === step
				? state.last
				: null;
			if (previous !== null
				&& previous.key === route.key
				&& previous.slot === slot
				&& previous.day === day
				&& sameBuckets(previous.buckets, buckets)) {
				return state;
			}
			let models = state.models;
			let days = state.days;
			if (previous !== null) {
				const previousRoute = { provider: previous.provider, model: previous.model, key: previous.key };
				models = applyModelDelta(
					models,
					previousRoute,
					previous.slot,
					previous.day,
					[-previous.buckets[0], -previous.buckets[1], -previous.buckets[2], -previous.buckets[3]],
					-1,
					0,
				);
				days = subtractDay(days, previous.day, previous.buckets[0] + previous.buckets[1] + previous.buckets[2] + previous.buckets[3]);
			}
			models = applyModelDelta(models, route, slot, day, buckets, 1, time);
			days = addDay(days, day, buckets[0] + buckets[1] + buckets[2] + buckets[3]);
			days = pruneDays(days, day);
			return {
				...state,
				route: { provider: route.provider, model: route.model },
				lastAt: Math.max(state.lastAt, time),
				models,
				days,
				last: {
					turn,
					step,
					key: route.key,
					provider: route.provider,
					model: route.model,
					slot,
					day,
					buckets,
				},
			};
		},
		wire: {
			viewSchema: VIEW_SCHEMA,
			// Only what a client can use: the `last` replacement slot is bookkeeping
			// between two `apply` calls and never leaves the host.
			view(state) {
				return {
					title: state.title,
					createdAt: state.createdAt,
					cwd: state.cwd,
					route: state.route,
					lastAt: state.lastAt,
					models: state.models,
					days: state.days,
				};
			},
			// The hour-of-week bands are large; keep them out of session-list
			// summaries while leaving them on the live session projection feed.
			summary: false,
		},
	};
}

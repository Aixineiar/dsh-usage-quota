/**
 * One session's usage projection as a client-facing row.
 *
 * The snapshot build, the live archive capture and the projection-cache
 * recovery all need the same shape, so they all build it here — one definition
 * keeps the live table, the archive record and a recovered record identical.
 *
 * @module dsh-usage-quota/row
 */

/** @param value - candidate number. @returns a non-negative integer. */
export function int(value) {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Sum the four priced buckets of one model entry.
 * @param entry - projection model entry.
 * @returns the token total.
 */
export function totalOf(entry) {
	return int(entry.uncachedInput) + int(entry.output) + int(entry.cacheRead) + int(entry.cacheWrite);
}

/**
 * Copy one model's per-day totals, keeping only the days the client still charts.
 * @param days - `{ 'YYYY-MM-DD': tokens }`.
 * @param floor - oldest day key to keep; `null` keeps every stored day.
 * @returns a compact copy.
 */
export function copyModelDays(days, floor) {
	const result = {};
	if (days === null || typeof days !== 'object') return result;
	for (const [day, value] of Object.entries(days)) {
		if (typeof day !== 'string' || day.length < 10) continue;
		if (typeof floor === 'string' && day < floor) continue;
		const tokens = int(value);
		if (tokens === 0) continue;
		result[day] = tokens;
	}
	return result;
}

/**
 * Copy a projection band map, keeping only well-formed slot arrays.
 * @param bands - `{ slot: [uncachedInput, output, cacheRead, cacheWrite] }`.
 * @returns a compact copy.
 */
export function copyBands(bands) {
	const result = {};
	if (bands === null || typeof bands !== 'object') return result;
	for (const [slot, value] of Object.entries(bands)) {
		const index = Number(slot);
		if (!Number.isInteger(index) || index < 0 || index > 167) continue;
		if (!Array.isArray(value) || value.length !== 4) continue;
		const buckets = value.map(int);
		if (buckets[0] + buckets[1] + buckets[2] + buckets[3] === 0) continue;
		result[String(index)] = buckets;
	}
	return result;
}

/**
 * Build the row for one session projection view.
 * @param sessionId - session id.
 * @param view - the `usageQuotaByModel` view value.
 * @param header - session header, used for the identity fields the view omits.
 * @param floor - oldest day key to keep; `null` keeps everything.
 * @param live - whether the session is still in the corpus.
 * @returns the row, or `null` when there is no id to attach it to.
 */
export function sessionRowOf(sessionId, view, header, floor, live) {
	const id = typeof sessionId === 'string' ? sessionId : '';
	if (id === '') return null;
	const head = header !== null && typeof header === 'object' ? header : {};
	const row = {
		sessionId: id,
		title: typeof view?.title === 'string' && view.title !== '' ? view.title : null,
		cwd: typeof view?.cwd === 'string' ? view.cwd : (typeof head.cwd === 'string' ? head.cwd : null),
		createdAt: int(head.createdAt) || int(view?.createdAt),
		updatedAt: int(view?.lastAt) || int(head.createdAt),
		origin: head.origin === 'subagent' ? 'subagent' : head.origin === 'side' ? 'side' : null,
		parentSessionId: typeof head.parentSession === 'string' ? head.parentSession : null,
		live: live === true,
		models: [],
		days: [],
		total: 0,
		requests: 0,
		bandsOmitted: false,
	};
	const models = view?.models !== null && typeof view?.models === 'object' ? view.models : {};
	for (const [key, entry] of Object.entries(models)) {
		if (entry === null || typeof entry !== 'object') continue;
		const provider = typeof entry.provider === 'string' ? entry.provider : '';
		const model = typeof entry.model === 'string' ? entry.model : '';
		if (provider === '' || model === '') continue;
		const buckets = {
			uncachedInput: int(entry.uncachedInput),
			output: int(entry.output),
			cacheRead: int(entry.cacheRead),
			cacheWrite: int(entry.cacheWrite),
		};
		const total = totalOf(entry);
		const requests = int(entry.requests);
		row.models.push({
			key,
			provider,
			model,
			...buckets,
			total,
			requests,
			days: copyModelDays(entry.days, floor),
			bands: copyBands(entry.bands),
		});
		row.total += total;
		row.requests += requests;
	}
	const days = view?.days !== null && typeof view?.days === 'object' ? view.days : {};
	for (const [day, value] of Object.entries(days)) {
		if (typeof day !== 'string' || day.length < 10) continue;
		if (typeof floor === 'string' && day < floor) continue;
		const tokens = int(value);
		if (tokens === 0) continue;
		row.days.push({ day, total: tokens });
	}
	return row;
}

/**
 * Constants the host half and the browser half must agree on.
 *
 * A client plugin cannot `import` a host module, so `scripts/build-client.mjs`
 * inlines this file into `client.js` by stripping the `export` keywords. That
 * is why everything here stays plain declarations: no imports, no `node:`
 * builtins, no environment reads at module scope.
 *
 * @module dsh-usage-quota/shared
 */

/** Session projection key. Deliberately namespaced against other plugins' units. */
export const PROJECTION_KEY = 'usageQuotaByModel';

/** Routes served by the host half. */
export const SNAPSHOT_PATH = '/api/usage-quota/snapshot';
export const PRICES_PATH = '/api/usage-quota/prices';
export const MODELS_PATH = '/api/usage-quota/models';

/** Days of history kept by the projection, archive and snapshot (364 + week alignment). */
export const HISTORY_DAYS = 371;

/** Days shown by the per-model month line chart. */
export const CHART_DAYS = 30;

/** Days shown by the per-model week line chart. */
export const CHART_WEEK_DAYS = 7;

/** Format version of the price document. */
export const PRICES_VERSION = 2;

/** Unit of every rate in the price document. */
export const PRICES_UNIT = 'per-1M-tokens';

/** Currencies a price document may declare. */
export const SUPPORTED_CURRENCIES = ['CNY', 'USD'];

/** Currency used when a document names none. */
export const DEFAULT_CURRENCY = 'CNY';

/** Display symbol per supported currency. */
const CURRENCY_SYMBOLS = { CNY: '\u00a5', USD: '$' };

/**
 * Normalize a declared currency to one this bundle supports.
 * @param value - candidate currency code.
 * @returns the upper-case code, or `''` when it is not supported.
 */
export function normalizeCurrency(value) {
	if (typeof value !== 'string') return '';
	const code = value.trim().toUpperCase();
	return SUPPORTED_CURRENCIES.indexOf(code) === -1 ? '' : code;
}

/**
 * Symbol a money amount is printed with.
 * @param code - currency code, possibly unsupported.
 * @returns the symbol, falling back to the default currency's.
 */
export function currencySymbol(code) {
	const normalized = normalizeCurrency(code);
	return CURRENCY_SYMBOLS[normalized === '' ? DEFAULT_CURRENCY : normalized];
}

/**
 * The host's provider-usage field for one stored bucket.
 *
 * The host `TokenUsage` contract names the fields `inputTokens` /
 * `outputTokens` / `cacheReadTokens` / `cacheWriteTokens`; this bundle stores
 * them as `uncachedInput` / `output` / `cacheRead` / `cacheWrite` (the units
 * the price document uses). That translation exists once, here, so no other
 * file has to know both vocabularies.
 */
export const TOKEN_BUCKETS = [
	{ field: 'inputTokens', bucket: 'uncachedInput' },
	{ field: 'outputTokens', bucket: 'output' },
	{ field: 'cacheReadTokens', bucket: 'cacheRead' },
	{ field: 'cacheWriteTokens', bucket: 'cacheWrite' },
];

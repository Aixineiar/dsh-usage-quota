/**
 * Sessions the usage page must not count.
 *
 * The side-chat bundle opens one throwaway session per sidebar conversation.
 * The running DSH marks those headers `origin: 'side'`; headers with a plain
 * origin carry the `侧边 · ` or `Side ·` title prefix, so both marks are
 * honoured.
 * Closing the panel deletes the session outright. Those sessions belong to the
 * sidebar, not to the work being measured, so they are excluded everywhere this
 * plugin aggregates — the corpus snapshot, the archive, and the projection-cache
 * recovery.
 *
 * The origin check covers the stock bundle; the title prefix covers the older
 * one, whose header carries no origin flag. Filtering by `cwd` is deliberately
 * avoided because it would drop unrelated sessions.
 *
 * @module dsh-usage-quota/exclude
 */

/** Title prefixes that mark a session as belonging to another surface. */
export const EXCLUDED_TITLE_PREFIXES = ['侧边 ·', 'Side ·'];

/**
 * Does one session title belong to an excluded surface?
 * @param title - session title, possibly `null`.
 * @returns whether the session is excluded.
 */
export function isExcludedTitle(title) {
	if (typeof title !== 'string') return false;
	const value = title.trimStart();
	return EXCLUDED_TITLE_PREFIXES.some(prefix => value.startsWith(prefix));
}

/**
 * Does one session row — live or stored — belong to an excluded surface?
 * @param row - object carrying a `title` field.
 * @returns whether the row is excluded.
 */
export function isExcludedRow(row) {
	return row !== null && typeof row === 'object'
		&& (row.origin === 'side' || isExcludedTitle(row.title));
}

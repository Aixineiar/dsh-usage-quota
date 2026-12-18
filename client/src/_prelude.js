/**
 * Browser half of the usage-quota bundle.
 *
 * Three surfaces:
 *   - `sidebar.footer.action`: the sidebar row that shows the open session's
 *     current-model usage (money once that model is priced),
 *   - `conversation.input.dock`: a null-rendering tracker that publishes the
 *     open session's model + usage to the sidebar through a module-level store,
 *   - `main` keys `usage-quota` / `usage-quota-prices`: the usage page and the
 *     dedicated price page.
 *
 * The model is the host's `modelSelection` projection, and — for a session that
 * has recorded nothing yet — the same per-session model directory the composer's
 * model seat renders (`recorded selection ?? deployment default`). Nothing here
 * polls, probes, or reverse-engineers the current model.
 *
 * GENERATED FILE — do not edit. The sources are `client/src/*.js`, plus the
 * shared `lib/shared.js` and `lib/schedule.js` inlined below. Rebuild with
 * `node scripts/build-client.mjs`; `--check` reports a stale bundle.
 */
window.__ModuleLoader__.load({
	id: '@aixineiar/dsh-usage-quota',
	factory(require) {
		var React = require('react');
		var h = React.createElement;

		/** Host primitives; a missing package degrades to local fallbacks. */
		var P = (function () {
			try {
				return require('@deepseek-ai/dsh-client-ui-primitives') || {};
			} catch (error) {
				return {};
			}
		})();


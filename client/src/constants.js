		//#region constants
		var NS = 'usage-quota';
		// `PROJECTION_KEY`, the three route paths, `PRICES_VERSION`, the currency
		// rules and `TOKEN_BUCKETS` arrive from the inlined `lib/shared.js` block
		// above, and the clock/day rules from `lib/schedule.js`: one definition per
		// concept, shared with the host half instead of copied by hand.
		var PRICES_STORAGE_KEY = 'dsh-usage-quota:prices:v2';
		var SCOPE_STORAGE_KEY = 'dsh-usage-quota:scope:v1';
		var ARCHIVE_STORAGE_KEY = 'dsh-usage-quota:archive:v1';
		var HEAT_STORAGE_KEY = 'dsh-usage-quota:heat:v1';
		var SPAN_STORAGE_KEY = 'dsh-usage-quota:span:v1';
		var MODEL_ORDER_STORAGE_KEY = 'dsh-usage-quota:modelOrder:v1';
		var SESSION_ORDER_STORAGE_KEY = 'dsh-usage-quota:sessionOrder:v1';
		var PAGE_SIZE_STORAGE_KEY = 'dsh-usage-quota:pageSize:v1';
		var PRICES_MODEL_STORAGE_KEY = 'dsh-usage-quota:pricesModel:v1';
		/** Accepted values of each remembered two-state choice. */
		var SCOPE_VALUES = ['session', 'total'];
		var ARCHIVE_VALUES = ['include', 'exclude'];
		var WEEK_MONTH_VALUES = ['week', 'month'];
		var ORDER_VALUES = ['time', 'tokens'];
		var ZERO_RATE = { input: 0, output: 0, cacheRead: 0 };
		/** The rates a user can price; one list feeds the math and the form. */
		var RATE_KEYS = ['input', 'output', 'cacheRead'];
		var DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
		/** Monday-first display order, the way a Chinese calendar reads a week. */
		var WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
		/** Rows offered by the table pager. */
		var PAGE_SIZES = [4, 10, 20, 50, 100];
		/** Rows per page until the reader picks another size. */
		var DEFAULT_PAGE_SIZE = 4;

		/**
		 * Categorical chart palette.
		 *
		 * These are NOT brand aliases: `--dsw-alias-brand-primary` is the neutral
		 * text colour (near-white on the dark theme), so a data series painted with
		 * it disappeared into the card. The five state hues (success / business /
		 * warn / done / error) are real colours in both themes, and their mixes fill
		 * out eight distinguishable slots. `styles.js` declares the `--uq-series-*`
		 * custom properties this list points at, so the palette is theme-aware and
		 * lives in one place.
		 */
		var SERIES = [
			'var(--uq-series-0)',
			'var(--uq-series-1)',
			'var(--uq-series-2)',
			'var(--uq-series-3)',
			'var(--uq-series-4)',
			'var(--uq-series-5)',
			'var(--uq-series-6)',
			'var(--uq-series-7)',
		];

		/**
		 * The single hue the activity heatmap fades out from. One hue with an
		 * opacity ramp reads as intensity; a categorical palette does not.
		 */
		var HEAT_HUE = 'var(--uq-heat-hue)';
		//#endregion

		/** Short month names for the English calendar header. */
		var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

		export {
			NS,
			PRICES_STORAGE_KEY,
			SCOPE_STORAGE_KEY,
			ARCHIVE_STORAGE_KEY,
			HEAT_STORAGE_KEY,
			SPAN_STORAGE_KEY,
			MODEL_ORDER_STORAGE_KEY,
			SESSION_ORDER_STORAGE_KEY,
			PAGE_SIZE_STORAGE_KEY,
			PRICES_MODEL_STORAGE_KEY,
			SCOPE_VALUES,
			ARCHIVE_VALUES,
			WEEK_MONTH_VALUES,
			ORDER_VALUES,
			ZERO_RATE,
			RATE_KEYS,
			DAY_KEYS,
			WEEK_ORDER,
			PAGE_SIZES,
			DEFAULT_PAGE_SIZE,
			SERIES,
			HEAT_HUE,
			MONTH_SHORT,
		};


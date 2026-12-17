		//#region small components
		/**
		 * One KPI card.
		 * @param props - `{label, value, hint, tone, tip}`.
		 * @returns the card element.
		 */
		function Kpi(props) {
			return tipped(h('div', { className: 'uq-kpi' },
				h('span', { className: 'uq-kpiLabel' }, props.label),
				h('span', { className: 'uq-kpiValue', 'data-tone': props.tone === 'muted' ? 'muted' : undefined }, props.value),
				props.hint === undefined ? null : h('span', { className: 'uq-kpiHint' }, props.hint)), props.tip);
		}

		/**
		 * A 100%-width segmented bar.
		 * @param props - `{segments, height}`; a segment may carry its own `title`.
		 * @returns the bar element.
		 */
		function StackedBar(props) {
			var segments = Array.isArray(props.segments) ? props.segments : [];
			var sum = 0;
			segments.forEach(function (segment) {
				sum += Math.max(0, segment.value || 0);
			});
			var height = props.height === undefined ? 10 : props.height;
			if (sum <= 0) return h('div', { className: 'uq-stack', style: { height: height } });
			return h('div', { className: 'uq-stack', style: { height: height } },
				segments.filter(function (segment) {
					return (segment.value || 0) > 0;
				}).map(function (segment, index) {
					var key = segment.key === undefined ? String(index) : segment.key;
					var label = segment.title === undefined ? segment.label + ' · ' + fmtTokens(segment.value) : segment.title;
					return h(React.Fragment, { key: key },
						tipped(h('div', {
							className: 'uq-stackPart',
							style: { width: (Math.max(0, segment.value) / sum) * 100 + '%', background: segment.color },
						}), label));
				}));
		}

		/**
		 * Legend matching one stacked bar.
		 * @param props - `{segments}`; a segment may carry `valueText` and `title`.
		 * @returns the legend element.
		 */
		function Legend(props) {
			return h('div', { className: 'uq-legend' }, (props.segments || []).map(function (segment, index) {
				var key = segment.key === undefined ? String(index) : segment.key;
				return h(React.Fragment, { key: key },
					tipped(h('span', { className: 'uq-legendItem' },
						h('span', { className: 'uq-swatch', style: { background: segment.color } }),
						segment.label,
						h('span', { className: 'uq-legendValue' }, segment.valueText === undefined ? fmtTokens(segment.value) : segment.valueText)), segment.title));
			}));
		}

		/**
		 * A horizontal ranking track.
		 * @param props - `{ratio, color}`; `color` is the row's own series colour,
		 * so a share bar reads as the same model the composition card paints.
		 * @returns the track element.
		 */
		function Track(props) {
			var ratio = typeof props.ratio === 'number' && Number.isFinite(props.ratio) ? Math.max(0, Math.min(1, props.ratio)) : 0;
			return h('div', { className: 'uq-track' },
				h('div', {
					className: 'uq-trackFill',
					style: {
						width: Math.max(ratio * 100, ratio > 0 ? 1.5 : 0) + '%',
						background: props.color === undefined || props.color === null ? undefined : props.color,
					},
				}));
		}

		/**
		 * The token classes of one record as a plain-text line. Text is preferred
		 * over a stacked bar here: the exact numbers are what the page is read for,
		 * and a bar at this size only hides them.
		 * @param record - one token total record.
		 * @returns the display text.
		 */
		function bucketText(record) {
			var source = record === null || record === undefined ? {} : record;
			return [
				t('kpi.uncached') + ' ' + fmtTokens(source.uncachedInput || 0),
				t('kpi.output') + ' ' + fmtTokens(source.output || 0),
				t('th.rate.cacheRead') + ' ' + fmtTokens(source.cacheRead || 0),
			].join(' · ');
		}

		/**
		 * The input side of one record: everything that was sent, cached or not.
		 * @param record - `{uncachedInput, cacheRead}`.
		 * @returns the token count.
		 */
		function inputSideOf(record) {
			var source = record === null || record === undefined ? {} : record;
			return (source.uncachedInput || 0) + (source.cacheRead || 0);
		}

		/**
		 * The `输入 / 输出` pair of one record, the form the provider table and its
		 * tooltip both report.
		 * @param record - one token total record.
		 * @returns the display text.
		 */
		function ioText(record) {
			var source = record === null || record === undefined ? {} : record;
			return fmtTokens(inputSideOf(source)) + ' / ' + fmtTokens(source.output || 0);
		}

		/**
		 * Hover hint through the host's own Tooltip primitive, so the popup keeps
		 * the DSH look instead of the browser's bare title bubble. A host that
		 * predates the primitive still gets the plain `title` attribute.
		 * @param element - the element to hint.
		 * @param label - tooltip content; missing or empty leaves the element as is.
		 * @returns the hinted element.
		 */
		function tipped(element, label) {
			if (label === undefined || label === null || label === '') return element;
			var Tooltip = P.Tooltip;
			if (typeof Tooltip !== 'function' && (Tooltip === null || typeof Tooltip !== 'object')) {
				return React.cloneElement(element, { title: label });
			}
			return h(Tooltip, {
				label: label,
				side: 'top',
				delayMs: 150,
				maxWidth: 360,
			}, element);
		}

		/**
		 * One share column cell: the ranking track plus its percentage.
		 *
		 * Two fillings share the cell so both tables keep one column width. A
		 * model row fills its track by that model's share of the page; a session
		 * row hands over `segments` instead, and the cell draws the composition
		 * card's own bar — one colour per model, its length that model's share of
		 * this session. The printed percentage stays the row's share of the page
		 * in both cases, so the column keeps one meaning.
		 * @param props - `{share, color, segments}`; `segments` uses the same shape
		 * `StackedBar` already takes (`key`, `value`, `color`, `title`).
		 * @returns the cell element.
		 */
		function ShareCell(props) {
			var share = typeof props.share === 'number' && Number.isFinite(props.share) ? Math.max(0, props.share) : 0;
			var label = fmtPercent(share);
			var filled = (Array.isArray(props.segments) ? props.segments : []).filter(function (segment) {
				return (segment.value || 0) > 0;
			});
			if (filled.length > 0) {
				// Not a second segmented bar: the card's bar, at the row's height.
				return h('div', { className: 'uq-share' },
					h(StackedBar, { segments: filled, height: 8 }),
					h('span', { className: 'uq-sharePct' }, label));
			}
			return tipped(h('div', { className: 'uq-share' },
				h(Track, { ratio: share, color: props.color }),
				h('span', { className: 'uq-sharePct' }, label)), label);
		}

		/**
		 * Column header for a data list: name, share, requests, tokens, money.
		 * Ordering is one control for both tables, not a click per column.
		 * @param props - `{first}`.
		 * @returns the header row element.
		 */
		function RowHead(props) {
			return h('div', { className: 'uq-tHead' },
				h('span', null, props.first),
				h('span', null, t('col.share')),
				h('span', { className: 'uq-tHeadNum' }, t('col.requests')),
				h('span', { className: 'uq-tHeadNum' }, t('col.tokens')),
				h('span', { className: 'uq-tHeadNum' }, t('col.money')));
		}

		/**
		 * Section shell with a title, an aside and optional header actions.
		 * @param props - `{title, note, aside, actions, children}`; `actions` is
		 * rendered at the right edge of the header, after the aside.
		 * @returns the card element.
		 */
		function Card(props) {
			return h('section', { className: 'uq-card' },
				h('div', { className: 'uq-cardHead' },
					h('h3', { className: 'uq-cardTitle' }, props.title),
					props.note === undefined ? null : h('p', { className: 'uq-cardNote' }, props.note),
					props.aside === undefined ? null : h('span', {
						className: 'uq-cardAside',
						// With actions in the row, the count sits next to them instead of
						// splitting the free space with them.
						'data-tail': props.actions === undefined ? undefined : '1',
					}, props.aside),
					props.actions === undefined ? null : h('div', { className: 'uq-cardActions' }, props.actions)),
				props.children);
		}

		/** @param props - `{text, tone}`. @returns an empty-state block. */
		function Empty(props) {
			return h('div', { className: 'uq-empty' }, props.text);
		}

		/**
		 * The single two-way choice control on both pages: the host's segmented tabs
		 * with the `label` / `id` / `panelId` the host itself passes, so the switch
		 * reads and announces the same way everywhere.
		 * @param props - `{id, label, items, value, onChange}`.
		 * @returns the tab element.
		 */
		function Tabs(props) {
			var SegmentedTabs = P.SegmentedTabs;
			var source = Array.isArray(props.items) ? props.items : [];
			var items = source.map(function (item) {
				return {
					value: item.value,
					label: item.label,
					id: props.id + '-' + item.value,
					panelId: props.id + '-panel-' + item.value,
				};
			});
			// The host strip slides its active pill by `index * 100%`, so a value
			// the items do not carry is index -1 and paints the pill outside the
			// strip — a stray floating box. Never hand it an unknown value.
			var value = props.value;
			var known = source.some(function (item) {
				return item.value === value;
			});
			if (known !== true) value = source.length === 0 ? undefined : source[0].value;
			if (typeof SegmentedTabs === 'function' || (SegmentedTabs !== null && typeof SegmentedTabs === 'object')) {
				return h(SegmentedTabs, {
					label: props.label,
					items: items,
					value: value,
					onChange: props.onChange,
				});
			}
			return TabStripView({ items: items, value: value, onChange: props.onChange, label: props.label });
		}

		/**
		 * The week/month switch both overview cards use: the host tab strip plus a
		 * one-line caption naming the current window, so the two cards cannot drift
		 * in wording or layout.
		 * @param props - `{id, label, value, onChange, caption}`.
		 * @returns the toggle row.
		 */
		function WeekMonthToggle(props) {
			return h('div', { className: 'uq-split', style: { marginBottom: '8px' } },
				h(Tabs, {
					id: props.id,
					label: props.label,
					items: [
						{ value: 'week', label: t('mode.week') },
						{ value: 'month', label: t('mode.month') },
					],
					value: props.value,
					onChange: props.onChange,
				}),
				h('span', { className: 'uq-grow' }),
				h('span', { className: 'uq-note' }, props.caption));
		}
		//#endregion


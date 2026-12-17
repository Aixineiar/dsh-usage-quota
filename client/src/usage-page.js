		//#region usage page
		/**
		 * Aggregate per-model bands and per-session cost out of the snapshot. This
		 * is the page's only money path: the sidebar total, the model table, the
		 * session table and the provider card all read what it computed.
		 * @param snapshot - corpus snapshot.
		 * @param doc - price document.
		 * @returns derived view data.
		 */
		function deriveUsage(snapshot, doc) {
			var models = Array.isArray(snapshot.models) ? snapshot.models : [];
			var sessions = Array.isArray(snapshot.sessions) ? snapshot.sessions : [];
			var priceModels = doc !== null && doc !== undefined && doc.models !== null && doc.models !== undefined ? doc.models : {};
			var bands = {};
			var results = [];
			var colors = {};
			var bandsOmitted = false;
			sessions.forEach(function (session) {
				if (session.bandsOmitted === true) bandsOmitted = true;
				session.models.forEach(function (model) {
					if (model.bands !== null && model.bands !== undefined) {
						mergeBands(bands[model.key] === undefined ? (bands[model.key] = {}) : bands[model.key], model.bands);
					}
				});
			});
			var money = 0;
			var priced = 0;
			var partialMoney = false;
			models.forEach(function (model) {
				var rules = priceModels[model.key] || null;
				var modelBands = bands[model.key] || {};
				var modelCost = moneyOf(rules, model, modelBands);
				if (modelCost !== null) {
					priced += 1;
					money += modelCost.value;
					if (!modelCost.exact) partialMoney = true;
				}
				results.push({
					model: model,
					rules: rules,
					bands: modelBands,
					money: modelCost === null ? null : modelCost.value,
					// Whether this one model's figure came from hour bands or from the
					// headline rate: the sidebar's warning is per model, not per corpus.
					exact: modelCost === null || modelCost.exact,
					// One colour per model, resolved here so the composition bar, the
					// daily chart and every share track paint the same model the same
					// way. The palette is assigned by position in `snapshot.models`,
					// which is the order all three surfaces already read.
					color: SERIES[results.length % SERIES.length],
				});
			});
			results.forEach(function (row) {
				colors[row.model.key] = row.color;
			});
			var sessionRows = sessions.map(function (session) {
				var sessionMoney = null;
				var complete = true;
				var cost = 0;
				session.models.forEach(function (model) {
					var modelCost = moneyOf(priceModels[model.key] || null, model);
					if (modelCost === null) {
						complete = false;
						return;
					}
					cost += modelCost.value;
				});
				if (complete) sessionMoney = cost;
				return { session: session, money: sessionMoney };
			});
			var bucketTotals = {
				uncachedInput: snapshot.totals?.uncachedInput || 0,
				output: snapshot.totals?.output || 0,
				cacheRead: snapshot.totals?.cacheRead || 0,
			};
			return {
				models: results,
				sessions: sessionRows,
				money: money,
				priced: priced,
				partialMoney: partialMoney || bandsOmitted,
				buckets: bucketTotals,
				bands: bands,
				// Model key → series colour, for the session rows: a session draws its
				// own models inside one track, so it must ask what each key is painted.
				colors: colors,
			};
		}

		/**
		 * The denominator of every cache-hit rate on the page: cache read against
		 * the whole input side.
		 * @param record - `{uncachedInput, cacheRead}`.
		 * @returns the input-side token count.
		 */
		function cacheBaseOf(record) {
			return inputSideOf(record);
		}

		/**
		 * Cache hit rate of one record.
		 * @param record - `{uncachedInput, cacheRead}`.
		 * @returns a 0–1 ratio.
		 */
		function cacheHitOf(record) {
			var base = cacheBaseOf(record);
			return base > 0 ? ((record === null || record === undefined ? 0 : record.cacheRead) || 0) / base : 0;
		}

		/**
		 * Fold the per-model rows into one row per provider, so a card can report
		 * what the provider was actually asked for — money included, since the
		 * price rules are resolved per model.
		 * @param modelRows - `derived.models`, one `{model, money}` per model.
		 * @returns provider rows, heaviest first.
		 */
		function providerRows(modelRows) {
			var rows = Array.isArray(modelRows) ? modelRows : [];
			var map = {};
			rows.forEach(function (entry) {
				var model = entry === null || entry === undefined ? null : entry.model;
				if (model === null || model === undefined) return;
				var name = typeof model.provider === 'string' && model.provider !== '' ? model.provider : '—';
				var row = map[name];
				if (row === undefined) {
					row = map[name] = {
						provider: name,
						requests: 0,
						total: 0,
						uncachedInput: 0,
						output: 0,
						cacheRead: 0,
						models: 0,
						priced: 0,
						money: 0,
					};
				}
				row.requests += model.requests || 0;
				row.total += model.total || 0;
				row.uncachedInput += model.uncachedInput || 0;
				row.output += model.output || 0;
				row.cacheRead += model.cacheRead || 0;
				row.models += 1;
				if (typeof entry.money === 'number' && Number.isFinite(entry.money)) {
					row.priced += 1;
					row.money += entry.money;
				}
			});
			return Object.keys(map)
				.map(function (name) {
					return map[name];
				})
				.sort(function (left, right) {
					return right.total - left.total;
				});
		}

		/**
		 * Provider summary: requests, tokens, share, input/output and cache hit
		 * rate per provider — the columns a billing console shows.
		 * @param props - `{rows, total}`; `total` is the page-wide token total.
		 * @returns the table element.
		 */
		function ProviderTable(props) {
			var rows = Array.isArray(props.rows) ? props.rows : [];
			if (rows.length === 0) return null;
			var total = props.total || 0;
			return h('div', { className: 'uq-prov' },
				h('div', { className: 'uq-tHead' },
					h('span', null, t('col.provider')),
					h('span', { className: 'uq-tHeadNum' }, t('col.requests')),
					h('span', { className: 'uq-tHeadNum' }, t('col.totalToken')),
					h('span', { className: 'uq-tHeadNum' }, t('col.share')),
					tipped(h('span', { className: 'uq-tHeadNum' }, t('col.io')), t('tip.io')),
					tipped(h('span', { className: 'uq-tHeadNum' }, t('col.cacheHit')), t('tip.cacheHit')),
					h('span', { className: 'uq-tHeadNum' }, t('col.money'))),
				rows.map(function (row) {
					var io = ioText(row);
					var priced = typeof row.priced === 'number' ? row.priced : 0;
					var moneyText = priced === 0 ? t('label.unpriced') : fmtMoney(row.money || 0);
					var moneyTip = priced === 0
						? t('label.unpriced')
						: t('label.priced') + ' ' + priced + ' / ' + (row.models || 0);
					return h('div', { key: row.provider, className: 'uq-tRow' },
						tipped(h('span', { className: 'uq-pName uq-overflow' }, row.provider), t('tip.provider')),
						h('span', { className: 'uq-pNum' }, String(row.requests || 0)),
						h('span', { className: 'uq-pNum' }, fmtTokens(row.total || 0)),
						h('span', { className: 'uq-pNum' }, fmtPercent(shareOf(row.total || 0, total))),
						tipped(h('span', { className: 'uq-pNum' }, io), io + '\n' + t('tip.io')),
						h('span', { className: 'uq-pNum' }, fmtPercent(cacheHitOf(row))),
						tipped(h('span', { className: 'uq-pNum', 'data-muted': priced === 0 ? '1' : '0' }, moneyText), moneyTip));
				}));
		}
		/**
		 * Table footer pager: row count, page-size picker, jump box and the two
		 * step buttons in one wrapping row.
		 * @param props - `{total, page, pageSize, onPage, onSize}`.
		 * @returns the footer element.
		 */
		function Pager(props) {
			var total = typeof props.total === 'number' && Number.isFinite(props.total) ? props.total : 0;
			var size = PAGE_SIZES.indexOf(props.pageSize) === -1 ? DEFAULT_PAGE_SIZE : props.pageSize;
			var pages = Math.max(1, Math.ceil(total / size));
			var page = Math.min(Math.max(1, props.page || 1), pages);
			var from = total === 0 ? 0 : (page - 1) * size + 1;
			var to = Math.min(total, page * size);
			var jumpState = React.useState(String(page));
			var jump = jumpState[0];
			var setJump = jumpState[1];
			var menuState = React.useState(false);
			var menuOpen = menuState[0];
			var setMenuOpen = menuState[1];
			React.useEffect(function () {
				setJump(String(page));
			}, [page]);
			var go = function (next) {
				var value = Math.min(Math.max(1, Math.round(next)), pages);
				if (value !== page && typeof props.onPage === 'function') props.onPage(value);
			};
			var commit = function () {
				var parsed = parseInt(jump, 10);
				if (isNaN(parsed)) {
					setJump(String(page));
					return;
				}
				go(parsed);
				setJump(String(Math.min(Math.max(1, parsed), pages)));
			};
			var unit = t('pager.unit');
			var sizeText = String(size);
			var pickSize = function (next) {
				setMenuOpen(false);
				if (PAGE_SIZES.indexOf(next) === -1 || next === size) return;
				if (typeof props.onSize === 'function') props.onSize(next);
			};
			var trigger = h(Button, {
				variant: 'outline',
				size: 'sm',
				onClick: function () {
					setMenuOpen(!menuOpen);
				},
			}, sizeText);
			var fallback = h(Button, {
				variant: 'outline',
				size: 'sm',
				onClick: function () {
					var index = PAGE_SIZES.indexOf(size);
					pickSize(PAGE_SIZES[(index + 1) % PAGE_SIZES.length]);
				},
			}, sizeText);
			var picker = Menu === null
				? fallback
				: h(Boundary, { fallback: fallback }, h(Menu, {
					open: menuOpen,
					anchor: trigger,
					items: PAGE_SIZES.map(function (value) {
						return { id: String(value), label: unit === '' ? String(value) : value + ' ' + unit };
					}),
					selectedId: String(size),
					align: 'start',
					portal: true,
					onSelect: function (id) {
						pickSize(parseInt(id, 10));
					},
					onClose: function () {
						setMenuOpen(false);
					},
				}));
			return h('div', { className: 'uq-pager' },
				h('span', { className: 'uq-pagerInfo' }, t('pager.total', { total: total }) + ' · ' + t('pager.range', { from: from, to: to })),
				h('div', { className: 'uq-pagerCtl' },
					h('span', { className: 'uq-pagerLabel' }, t('pager.perPage')),
					picker,
					unit === '' ? null : h('span', { className: 'uq-pagerLabel' }, unit),
					h('span', { className: 'uq-pagerLabel' }, t('pager.jumpTo')),
					h(Input, {
						className: 'uq-input uq-jump',
						value: jump,
						inputMode: 'numeric',
						// The visible "跳至" is a sibling, not a label: without this a
						// screen reader announces a nameless edit box.
						'aria-label': t('pager.jumpTo') + ' ' + t('pager.pageUnit'),
						onChange: function (event) {
							setJump(event.target.value);
						},
						onKeyDown: function (event) {
							if (event.key === 'Enter') commit();
						},
						onBlur: commit,
					}),
					h('span', { className: 'uq-pagerLabel' }, t('pager.pageUnit')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						disabled: page <= 1,
						onClick: function () {
							go(page - 1);
						},
					}, t('pager.prev')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						disabled: page >= pages,
						onClick: function () {
							go(page + 1);
						},
					}, t('pager.next')),
					h('span', { className: 'uq-pagerLabel' }, t('pager.of', { page: page, pages: pages }))));
		}

		/**
		 * @param props - `{data, total}`.
		 * @returns the model composition card.
		 */
		function ModelComposition(props) {
			var total = props.total || 0;
			var segments = props.data.map(function (row, index) {
				var share = shareOf(row.model.total || 0, total);
				return {
					key: row.model.key,
					label: modelLabelOf(row.model.provider, row.model.model),
					value: row.model.total,
					color: row.color === undefined || row.color === null ? SERIES[index % SERIES.length] : row.color,
					title: modelHintOf(row.model.provider, row.model.model) + ' · ' + fmtTokens(row.model.total) + ' · ' + fmtPercent(share),
					valueText: fmtTokens(row.model.total) + ' · ' + fmtPercent(share),
				};
			});
			if (segments.length === 0) return h(Empty, { text: t('empty.models') });
			return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
				h('p', { className: 'uq-note' }, t('note.composition')),
				h(StackedBar, { segments: segments, height: 12 }),
				h(Legend, { segments: segments }));
		}

		/**
		 * One table row: name block, share bar, tokens, money. The model table and
		 * the session table are the same four columns, so both draw this one.
		 * @param props - `{name, share, color, segments, requests, total, money}`;
		 * `color` is the row's single model colour, `segments` the per-model split
		 * a session row draws instead.
		 * @returns the row element.
		 */
		function DataRow(props) {
			return h('div', { className: 'uq-tRow' },
				h('div', { className: 'uq-rowName' }, props.name),
				h(ShareCell, { share: props.share, color: props.color, segments: props.segments }),
				h('span', { className: 'uq-rowNum' }, String(props.requests === undefined ? 0 : props.requests)),
				h('span', { className: 'uq-rowNum' }, fmtTokens(props.total)),
				h('span', { className: 'uq-rowNum', 'data-muted': props.money === null ? '1' : '0' },
					props.money === null ? t('label.unpriced') : fmtMoney(props.money)));
		}

		/**
		 * @param props - `{row, total}`; `total` is the corpus token total, so the
		 * share column reads this model against every token on the page.
		 * @returns the model row element.
		 */
		function ModelRow(props) {
			var row = props.row;
			var total = row.model.total || 0;
			var share = shareOf(total, props.total);
			var breakdown = bucketText(row.model);
			var label = modelLabelOf(row.model.provider, row.model.model);
			var rowTitle = modelHintOf(row.model.provider, row.model.model)
				+ '\n' + t('col.tokens') + ' ' + fmtTokens(total) + ' · ' + t('label.share') + ' ' + fmtPercent(share)
				+ '\n' + (row.money === null ? t('label.unpriced') : t('kpi.cost') + ' ' + fmtMoney(row.money))
				+ '\n' + (row.model.sessions || 0) + ' ' + t('col.sessions') + ' · ' + (row.model.requests || 0) + ' ' + t('label.requests')
				+ '\n' + breakdown;
			return h(DataRow, {
				share: share,
				// The row's bar is painted by the same colour the composition card
				// gives this model, so the two blocks can be read against each other.
				color: row.color,
				total: total,
				requests: row.model.requests || 0,
				money: row.money,
				name: [
					tipped(h('span', { className: 'uq-rowTitle' }, label), rowTitle),
					h('span', { className: 'uq-rowMeta' }, row.model.provider + ' · ' + (row.model.sessions || 0) + ' ' + t('col.sessions')),
					tipped(h('span', { className: 'uq-rowMeta uq-break' }, breakdown), breakdown),
				],
			});
		}

		/**
		 * @param props - `{row, total, colors, priceModels}`; `total` is the
		 * corpus token total the session share is measured against, `colors` the
		 * model-key → series colour map the share track is painted with.
		 * @returns one session row with an expandable model breakdown.
		 */
		function SessionRow(props) {
			var expanded = React.useState(false);
			var open = expanded[0];
			var setOpen = expanded[1];
			var session = props.row.session;
			var models = Array.isArray(session.models) ? session.models : [];
			var total = session.total || 0;
			var share = shareOf(total, props.total);
			var money = props.row.money;
			var colors = props.colors === null || props.colors === undefined ? {} : props.colors;
			var colorOf = function (model) {
				var color = colors[model.key];
				return color === undefined || color === null ? SERIES[0] : color;
			};
			// The session's track is the composition bar, scoped to this session:
			// one segment per model it used, each length that model's share of the
			// session's own tokens. The printed percentage stays the row's share of
			// the whole page, as in the model table.
			var segments = models.map(function (model) {
				var modelShare = shareOf(model.total || 0, total);
				var modelLabel = modelLabelOf(model.provider, model.model);
				return {
					key: model.key,
					value: model.total || 0,
					color: colorOf(model),
					title: modelLabel + ' · ' + fmtTokens(model.total || 0) + ' · ' + fmtPercent(modelShare),
				};
			});
			var title = session.title !== null && session.title !== '' ? session.title : (session.cwd || session.sessionId.slice(0, 12));
			var age = fmtAge(session.updatedAt);
			var stamp = fmtStamp(session.updatedAt);
			var meta = models.length + ' ' + t('label.model') + (age === '' ? '' : ' · ' + age);
			var tags = [];
			if (session.deleted === true) tags.push(h(Tag, { key: 'deleted', tone: 'warning' }, t('label.deleted')));
			else if (session.archived === true) tags.push(h(Tag, { key: 'archived', tone: 'neutral' }, t('label.archived')));
			if (session.origin === 'subagent') tags.push(h(Tag, { key: 'subagent', tone: 'neutral' }, t('label.subagent')));
			if (session.live === true) tags.push(h(Tag, { key: 'live', tone: 'success' }, t('label.live')));
			// The expand control is a host Button, not a drawn chevron: it keeps the
			// table row a plain grid, so every column stays where the header says.
			var toggle = h(Button, {
				variant: 'ghost',
				size: 'sm',
				className: 'uq-itemToggle',
				icon: h('span', { className: 'uq-chevron', 'data-open': open ? '1' : '0' }, iconAt(IconChevronLeft, 12)),
				'aria-expanded': open,
				'aria-label': t('col.model'),
				onClick: function () {
					setOpen(!open);
				},
			});
			return h('div', { className: 'uq-item' },
				h(DataRow, {
					share: share,
					segments: segments,
					total: total,
					requests: session.requests || 0,
					money: money,
					name: [
						h('div', { className: 'uq-nameLine' },
							tipped(toggle, open ? t('action.close') : t('col.model')),
							tipped(h('span', { className: 'uq-rowTitle' }, title), title)),
						h('div', { className: 'uq-metaLine' },
							tags,
							tipped(h('span', { className: 'uq-rowMeta uq-overflow' }, meta), stamp === '' ? meta : stamp)),
					],
				}),
				open
					? h('div', { className: 'uq-subList' },
						models.map(function (model) {
							var rules = props.priceModels[model.key] || null;
							var modelMoney = moneyOf(rules, model, model.bands || {});
							var modelShare = shareOf(model.total || 0, total);
							var modelBreak = bucketText(model);
							var modelLabel = modelLabelOf(model.provider, model.model);
							var modelHint = modelHintOf(model.provider, model.model);
							return h('div', { key: model.key, className: 'uq-subRow' },
								h('div', { className: 'uq-subName' },
									tipped(h('span', { className: 'uq-overflow' }, modelLabel), modelHint),
									tipped(h('span', { className: 'uq-subBreak uq-overflow' }, modelBreak), modelBreak)),
								h(ShareCell, { share: modelShare, color: colorOf(model) }),
								h('span', { className: 'uq-subNum' }, String(model.requests || 0)),
								h('span', { className: 'uq-subNum' }, fmtTokens(model.total)),
								h('span', { className: 'uq-subNum' }, modelMoney === null ? '' : fmtMoney(modelMoney.value)));
						}))
					: null);
		}

		/**
		 * Order rows by one column. Values the getter reports as `null`/`undefined`
		 * (an unpriced row, a model with no timestamp) sink to the bottom in both
		 * directions instead of pretending to be zero.
		 * @param rows - rows in their default order.
		 * @param sort - `{key, dir}` where `dir` is -1 or 1, or `null`.
		 * @param sorts - column key to value getter.
		 * @returns a new array, or `rows` itself when nothing is sorted.
		 */
		function sortRowsOf(rows, sort, sorts) {
			if (sort === null || sort === undefined) return rows;
			var getter = sorts === null || sorts === undefined ? undefined : sorts[sort.key];
			if (typeof getter !== 'function') return rows;
			var copy = rows.slice();
			copy.sort(function (left, right) {
				var a = getter(left);
				var b = getter(right);
				var aEmpty = a === null || a === undefined;
				var bEmpty = b === null || b === undefined;
				if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : (aEmpty ? 1 : -1);
				if (a === b) return 0;
				return a < b ? -sort.dir : sort.dir;
			});
			return copy;
		}

		/**
		 * The order control drawn in a card header: 「按时间」 or 「按 token」. Each
		 * table gets its own instance, so one card's order never moves the other's.
		 * @param props - `{id, value, onChange}`; `value` is `'time'` or `'tokens'`.
		 * @returns the control element.
		 */
		function OrderTabs(props) {
			return h('div', { className: 'uq-order' },
				h(Tabs, {
					id: props.id,
					label: t('label.order'),
					items: [
						{ value: 'time', label: t('order.time') },
						{ value: 'tokens', label: t('order.tokens') },
					],
					value: props.value,
					onChange: props.onChange,
				}));
		}

		/**
		 * One page of rows with the pager pinned to the card foot, so two
		 * side-by-side cards line up however few rows they hold. Both tables draw
		 * this, which is what keeps page state, slicing, sorting and the footer
		 * identical.
		 * @param props - `{title, unit, empty, first, className, rows, keyOf, sort, sorts, renderRow}`.
		 * @returns the card element.
		 */
		function PagedCard(props) {
			var rows = Array.isArray(props.rows) ? props.rows : [];
			var pageState = React.useState(1);
			var sizeState = React.useState(pageSizeStored());
			var size = sizeState[0];
			var sort = props.sort === undefined ? null : props.sort;
			// Reordering must not leave the reader on a page that now means something
			// else, so a changed order starts again at the first page.
			var sortKey = sort === null ? '' : sort.key + ':' + sort.dir;
			React.useEffect(function () {
				pageState[1](1);
			}, [sortKey]);
			var order = sortRowsOf(rows, sort, props.sorts);
			var pages = Math.max(1, Math.ceil(order.length / size));
			var page = Math.min(pageState[0], pages);
			var from = (page - 1) * size;
			var slice = order.slice(from, page * size);
			var keyOf = typeof props.keyOf === 'function' ? props.keyOf : function () { return ''; };
			var keys = slice.map(keyOf);
			return h(Card, { title: props.title, aside: rows.length + ' ' + props.unit, actions: props.actions },
				rows.length === 0 ? h(Empty, { text: props.empty })
					: h(React.Fragment, null,
						h(RowHead, { first: props.first }),
						h(AnimatedRows, {
							className: props.className,
							rowKeys: keys,
							ready: true,
							resetKey: '',
						}, slice.map(props.renderRow)),
						h(Pager, {
							total: rows.length,
							page: page,
							pageSize: size,
							onPage: function (next) {
								pageState[1](next);
							},
							onSize: function (next) {
								sizeState[1](next);
								pageSizeSave(next);
								pageState[1](1);
							},
						})));
		}

		/**
		 * Provider card: the per-provider summary on its own row under the two
		 * tables, so it reads as a block of its own instead of a footnote.
		 * @param props - `{rows, total}`.
		 * @returns the card element.
		 */
		function ProviderCard(props) {
			var rows = Array.isArray(props.rows) ? props.rows : [];
			if (rows.length === 0) return null;
			return h(Card, { title: t('title.byProvider'), aside: rows.length + ' ' + t('label.items') },
				h(ProviderTable, { rows: rows, total: props.total }));
		}

		/**
		 * Split one series into the runs that may be drawn as a line.
		 *
		 * A day with no tokens sits exactly on the axis, so a segment between two
		 * such days IS the axis: drawn, it paints a second baseline in the series
		 * colour and buries the axis labels under a coloured ruler. Those segments
		 * are dropped; every other segment — including the one that leaves or
		 * rejoins the baseline — is kept, so a peak still rises out of the axis
		 * instead of floating free.
		 * @param values - one series, day by day.
		 * @returns point runs (index lists, each at least two long).
		 */
		function lineRuns(values) {
			var runs = [];
			var current = null;
			for (var index = 0; index < values.length - 1; index += 1) {
				if (!(values[index] > 0) && !(values[index + 1] > 0)) {
					current = null;
					continue;
				}
				if (current === null) {
					current = [index];
					runs.push(current);
				}
				current.push(index + 1);
			}
			return runs;
		}

		/**
		 * Daily tokens per model over the last 30 days, one line per model.
		 *
		 * The window is the HOST's calendar day, not the browser's: the host
		 * buckets every token into its own local day, so a browser in another time
		 * zone would otherwise shift the whole chart by a day (and label the points
		 * with the wrong weekday). `timezone` is `snapshot.timezone`.
		 *
		 * Hovering anywhere in the plot draws a vertical cursor at the nearest day
		 * and opens one panel with that day's total and every model's tokens and
		 * share, so a glance gives the whole picture instead of one point at a
		 * time. When the corpus carries no per-model days (an older host), the
		 * chart falls back to one aggregate line from `totals`.
		 * @param props - `{models, totals, timezone}`; `totals` is `snapshot.days`.
		 * @returns the chart element.
		 */
		function ModelDayChart(props) {
			var spanState = React.useState(spanModeStored);
			var span = spanState[0];
			var setSpan = spanState[1];
			var spanDays = span === 'week' ? 7 : 30;
			var days = dayWindow(hostToday(props.timezone), spanDays);
			var series = (Array.isArray(props.models) ? props.models : []).map(function (row, index) {
				var byDay = row.model.days !== null && typeof row.model.days === 'object' ? row.model.days : {};
				return {
					key: row.model.key,
					label: modelLabelOf(row.model.provider, row.model.model),
					color: row.color === undefined || row.color === null ? SERIES[index % SERIES.length] : row.color,
					values: days.map(function (day) {
						return typeof byDay[day] === 'number' ? byDay[day] : 0;
					}),
					total: row.model.total || 0,
				};
			});
			var max = 0;
			var peakOf = function (lines) {
				var peak = 0;
				lines.forEach(function (line) {
					line.values.forEach(function (value) {
						if (value > peak) peak = value;
					});
				});
				return peak;
			};
			max = peakOf(series);
			if (max <= 0) {
				var provided = {};
				(Array.isArray(props.totals) ? props.totals : []).forEach(function (entry) {
					if (entry === null || typeof entry !== 'object' || typeof entry.day !== 'string') return;
					var value = typeof entry.total === 'number' && Number.isFinite(entry.total) ? entry.total : 0;
					provided[entry.day] = (provided[entry.day] || 0) + value;
				});
				var fallback = days.map(function (day) {
					return provided[day] || 0;
				});
				var fallbackTotal = fallback.reduce(function (sum, value) {
					return sum + value;
				}, 0);
				series = fallbackTotal > 0
					? [{ key: '__all__', label: t('scope.total'), color: SERIES[0], values: fallback, total: fallbackTotal }]
					: [];
				max = peakOf(series);
			}
			var hoverState = React.useState(null);
			var hover = hoverState[0];
			var setHover = hoverState[1];
			if (series.length === 0 || max <= 0) return h(Empty, { text: t('empty.days') });
			var dayTotals = days.map(function (_day, index) {
				var sum = 0;
				series.forEach(function (line) {
					sum += line.values[index];
				});
				return sum;
			});
			var dayLabels = days.map(function (day) {
				return fmtDay(day) + ' ' + t('weekday.' + DAY_KEYS[weekdayOfDay(day)]);
			});
			var W = 1560;
			var H = 200;
			var left = 68;
			var right = 20;
			var top = 14;
			var bottom = 30;
			var plotWidth = W - left - right;
			var plotHeight = H - top - bottom;
			var xOf = function (index) {
				return left + (days.length <= 1 ? 0 : (index / (days.length - 1)) * plotWidth);
			};
			var yOf = function (value) {
				return top + plotHeight - (max > 0 ? (value / max) * plotHeight : 0);
			};
			var axis = [0, 0.5, 1].map(function (ratio) {
				var y = yOf(max * ratio);
				return h('g', { key: 'g' + ratio },
					h('line', { className: 'uq-chartGrid', x1: left, x2: W - right, y1: y, y2: y }),
					h('text', { className: 'uq-chartAxis', x: left - 10, y: y + 4, textAnchor: 'end' }, fmtTokens(max * ratio)));
			});
			var tickIndexes = days.length <= 7
				? days.map(function (_day, index) {
					return index;
				})
				: [0, 5, 10, 15, 20, 25, 29].filter(function (index) {
					return index < days.length;
				});
			var ticks = tickIndexes.map(function (index) {
				return h('text', { key: 'x' + index, className: 'uq-chartAxis', x: xOf(index), y: H - 10, textAnchor: 'middle' }, fmtDay(days[index]));
			});
			var onMove = function (event) {
				var box = event.currentTarget.getBoundingClientRect();
				if (!(box.width > 0) || days.length <= 1) return;
				var x = ((event.clientX - box.left) / box.width) * W;
				var index = Math.round(((x - left) / plotWidth) * (days.length - 1));
				setHover(Math.max(0, Math.min(days.length - 1, index)));
			};
			var onLeave = function () {
				setHover(null);
			};
			var cursor = hover === null ? null : h('g', null,
				h('line', {
					className: 'uq-chartCursor',
					x1: xOf(hover),
					x2: xOf(hover),
					y1: top,
					y2: top + plotHeight,
				}),
				series.map(function (line) {
					// The cursor marks the day's real values; a zero day has no mark
					// to point at, and one on the axis would read as a plotted zero.
					if (!(line.values[hover] > 0)) return null;
					return h('circle', {
						key: 'hv' + line.key,
						cx: xOf(hover),
						cy: yOf(line.values[hover]),
						r: 3.6,
						fill: line.color,
					});
				}));
			var popup = null;
			if (hover !== null) {
				var percent = (xOf(hover) / W) * 100;
				var flip = percent > 62;
				var shown = series
					.filter(function (line) {
						return line.values[hover] > 0;
					})
					.sort(function (leftLine, rightLine) {
						return rightLine.values[hover] - leftLine.values[hover];
					});
				popup = h('div', {
					className: 'uq-tipCard',
					style: {
						left: percent + '%',
						transform: 'translate(' + (flip ? '-100%' : '0') + ', 0)',
					},
				},
					h('div', { className: 'uq-tipHead' },
						h('span', null, dayLabels[hover]),
						h('span', { className: 'uq-tipSum' }, fmtTokens(dayTotals[hover]) + ' ' + t('label.tokens'))),
					shown.length === 0
						? h('div', { className: 'uq-tipEmpty' }, t('label.noUsage'))
						: shown.map(function (line) {
							var share = shareOf(line.values[hover], dayTotals[hover]);
							return h('div', { className: 'uq-tipRow', key: line.key },
								h('span', { className: 'uq-tipDot', style: { background: line.color } }),
								tipped(h('span', { className: 'uq-tipName' }, line.label), line.label),
								h('span', { className: 'uq-tipNum' }, fmtTokens(line.values[hover])),
								h('span', { className: 'uq-tipNum' }, fmtPercent(share)));
						}));
			}
			return h('div', { className: 'uq-centerWide' },
				h(WeekMonthToggle, {
					id: 'uq-span',
					label: t('title.daily'),
					value: span,
					onChange: function (next) {
						var chosen = next === 'month' ? 'month' : 'week';
						setSpan(chosen);
						spanModeSave(chosen);
					},
					caption: span === 'week' ? t('desc.dailyWeek') : t('desc.dailyMonth'),
				}),
				h('div', { className: 'uq-chartWrap' },
					h('svg', {
						className: 'uq-chart',
						viewBox: '0 0 ' + W + ' ' + H,
						role: 'img',
						'aria-label': t('title.daily'),
						onMouseMove: onMove,
						onMouseLeave: onLeave,
					},
						axis,
						ticks,
						series.map(function (line) {
							return h('g', { key: line.key },
								lineRuns(line.values).map(function (run) {
									return h('polyline', {
										key: 'l' + run[0],
										className: 'uq-chartLine',
										points: run.map(function (index) {
											return xOf(index) + ',' + yOf(line.values[index]);
										}).join(' '),
										stroke: line.color,
									});
								}),
								// No marker on a zero day: it would sit on the axis, the
								// very overlap the line runs above already avoid.
								line.values.map(function (value, index) {
									if (!(value > 0)) return null;
									return h('circle', {
										key: 'p' + index,
										className: 'uq-chartDot',
										cx: xOf(index),
										cy: yOf(value),
										r: hover === index ? 0 : 2.2,
										fill: line.color,
									});
								}));
						}),
						cursor),
					popup),
				h(Legend, {
					segments: series.map(function (line) {
						return { key: line.key, label: line.label, value: line.total, color: line.color };
					}),
				}));
		}

		/**
		 * Paint one heat cell from its share of the peak.
		 *
		 * One hue with a ramp of mixes, not a categorical colour: intensity is the
		 * value being encoded, and the neutral brand alias used to make the whole
		 * grid read as "empty" on the dark theme.
		 * @param ratio - cell value ÷ peak, in `[0,1]`.
		 * @returns a `background` value, or `undefined` for an empty cell.
		 */
		function heatFill(ratio) {
			if (!(ratio > 0)) return undefined;
			return 'color-mix(in oklab, ' + HEAT_HUE + ' ' + Math.round(10 + ratio * 80) + '%, var(--dsw-alias-bg-layer-2))';
		}

		/**
		 * One cell tip, worded the same way in both views.
		 * @param scope - what the cell covers, e.g. `周一 09:00` or `2026-11-13 周五`.
		 * @param total - tokens in the cell.
		 * @param ratio - cell value ÷ peak.
		 * @returns the tooltip text.
		 */
		function heatTip(scope, total, ratio) {
			return scope + ' · ' + fmtTokens(total) + ' ' + t('label.tokens')
				+ (total > 0 ? ' · ' + fmtPercent(ratio) + ' ' + t('label.ofPeak') : ' · ' + t('label.noUsage'));
		}

		/**
		 * The single heat grid both activity views draw: one corner cell, a header
		 * row of column labels, then a label plus cells for each weekday. Week and
		 * month only differ in what they feed it — 24 hour columns of a week, or one
		 * column per week of a year — so cell size, gap, corner and tooltip stay
		 * identical across the two views.
		 * @param props - `{corner, cols, colLabel, rowLabel, cell, peak, labelWidth}`;
		 * `labelWidth` widens the weekday column where a row label carries a mark.
		 * @returns the grid element.
		 */
		function HeatGrid(props) {
			var nodes = [h('div', { key: 'corner', className: 'uq-gridCorner' }, props.corner || '')];
			for (var column = 0; column < props.cols; column += 1) {
				nodes.push(h('div', { key: 'c' + column, className: 'uq-gridCol' }, props.colLabel(column)));
			}
			WEEK_ORDER.forEach(function (weekday, row) {
				nodes.push(h('div', { key: 'r' + weekday, className: 'uq-gridRow' }, props.rowLabel(row, weekday)));
				for (var column = 0; column < props.cols; column += 1) {
					var cell = props.cell(column, row, weekday);
					if (cell === null) {
						nodes.push(h('div', { key: 'e' + row + '-' + column, className: 'uq-gridBlank' }));
						continue;
					}
					var ratio = props.peak > 0 ? cell.total / props.peak : 0;
					var tip = heatTip(cell.scope, cell.total, ratio);
					nodes.push(tipped(h('div', {
						key: cell.key,
						className: 'uq-cell uq-cellSquare',
						style: { background: heatFill(ratio) },
						// A tooltip is a mouse affordance. These two attributes are the
						// keyboard and screen-reader equivalent: every cell is a tab stop
						// that announces its own date and numbers.
						tabIndex: 0,
						role: 'img',
						'aria-label': tip,
					}), tip));
				}
			});
			return h('div', {
				className: 'uq-grid',
				role: 'group',
				'aria-label': props.label,
				style: { gridTemplateColumns: (props.labelWidth === undefined ? 26 : props.labelWidth) + 'px repeat(' + props.cols + ', minmax(0,1fr))' },
			}, nodes);
		}

		/**
		 * Week view: 24 hour columns over the all-history weekday rhythm.
		 *
		 * The block's width belongs to the card, not to this view (see
		 * `ActivityHeatmap`): the week is the tall one because its 24 columns are
		 * wide, and the width never changes when the reader switches to 月.
		 * @param props - `{bands, timezone}`; merged hour-of-week bands keyed by
		 * model, and the host's calendar zone, which decides "today's weekday".
		 * @returns the grid element.
		 */
		function WeekHeat(props) {
			var bands = props.bands !== null && typeof props.bands === 'object' ? props.bands : {};
			var totals = new Array(168).fill(0);
			for (var key in bands) {
				if (!Object.prototype.hasOwnProperty.call(bands, key)) continue;
				var slots = bands[key];
				if (slots === null || typeof slots !== 'object') continue;
				for (var slot in slots) {
					if (!Object.prototype.hasOwnProperty.call(slots, slot)) continue;
					var index = Number(slot);
					if (!Number.isInteger(index) || index < 0 || index > 167) continue;
					var value = slots[slot];
					if (!Array.isArray(value)) continue;
					totals[index] += (value[0] || 0) + (value[1] || 0) + (value[2] || 0);
				}
			}
			var max = 0;
			totals.forEach(function (total) {
				if (total > max) max = total;
			});
			if (max <= 0) return h(Empty, { text: t('empty.days') });
			// Monday-first grid: every weekday after today's has not happened yet this
			// week, so what its row shows is that day of last week. The row says so in
			// full — 上周四 — painted red, instead of a separate mark beside the name.
			var todayIndex = (weekdayOfDay(hostToday(props.timezone)) + 6) % 7;
			return h(React.Fragment, null,
				h('p', { className: 'uq-note', style: { marginBottom: '6px' } },
					t('label.max') + ' ' + fmtTokens(max) + ' ' + t('label.tokens')),
				h(HeatGrid, {
					corner: '',
					cols: 24,
					peak: max,
					// Room for a three-character label: 上周四.
					labelWidth: 34,
					label: t('title.heatmap') + ' · ' + t('heat.weekCaption'),
					colLabel: function (hour) {
						return hour % 3 === 0 ? String(hour).padStart(2, '0') + ':00' : '';
					},
					rowLabel: function (row, weekday) {
						var label = t('weekday.' + DAY_KEYS[weekday]);
						if (!((weekday + 6) % 7 > todayIndex)) return label;
						return h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, t('label.lastWeek') + label);
					},
					cell: function (hour, row, weekday) {
						return {
							key: weekday + '-' + hour,
							scope: t('weekday.' + DAY_KEYS[weekday]) + ' ' + String(hour).padStart(2, '0') + ':00',
							total: totals[weekday * 24 + hour],
						};
					},
				}));
		}

		/**
		 * Month view: one column per week of the past year, one cell per day, with
		 * the month written over the column where it starts.
		 *
		 * Pure day-key arithmetic on the host's calendar: a `Date` here would be
		 * read in the browser's time zone, which is exactly the off-by-one this view
		 * must not have.
		 * @param props - `{days, timezone}`; `snapshot.days` day totals and
		 * `snapshot.timezone`.
		 * @returns the grid element.
		 */
		function MonthHeat(props) {
			var totals = {};
			(Array.isArray(props.days) ? props.days : []).forEach(function (entry) {
				if (entry === null || typeof entry !== 'object' || typeof entry.day !== 'string') return;
				var value = typeof entry.total === 'number' && Number.isFinite(entry.total) ? entry.total : 0;
				totals[entry.day] = (totals[entry.day] || 0) + value;
			});
			var today = hostToday(props.timezone);
			var start = shiftDay(today, -364);
			// Rewind to the Monday that opens that week, so every column is a week.
			start = shiftDay(start, -((weekdayOfDay(start) + 6) % 7));
			var weeks = [];
			for (var cursor = start; cursor <= today; cursor = shiftDay(cursor, 7)) {
				var column = [];
				for (var step = 0; step < 7; step += 1) {
					var day = shiftDay(cursor, step);
					column.push(day <= today ? day : null);
				}
				weeks.push(column);
			}
			var max = 0;
			weeks.forEach(function (column) {
				column.forEach(function (day) {
					if (day === null) return;
					var total = totals[day] || 0;
					if (total > max) max = total;
				});
			});
			if (max <= 0) return h(Empty, { text: t('empty.days') });
			var labels = {};
			var lastMonth = -1;
			var lastLabel = -8;
			weeks.forEach(function (column, index) {
				var firstDay = null;
				column.forEach(function (day) {
					if (firstDay === null && day !== null) firstDay = day;
				});
				if (firstDay === null) return;
				var month = Number(firstDay.slice(5, 7));
				if (month === lastMonth) return;
				lastMonth = month;
				if (index - lastLabel < 3) return;
				lastLabel = index;
				labels[index] = fmtMonthShort(month);
			});
			return h(React.Fragment, null,
				h('p', { className: 'uq-note', style: { marginBottom: '6px' } },
					start + ' – ' + today + ' · ' + t('label.max') + ' ' + fmtTokens(max) + ' ' + t('label.tokens')),
				h(HeatGrid, {
					corner: '',
					cols: weeks.length,
					peak: max,
					label: t('title.heatmap') + ' · ' + t('heat.monthCaption'),
					colLabel: function (index) {
						return labels[index] || '';
					},
					rowLabel: function (row, weekday) {
						return weekday === 1 || weekday === 3 || weekday === 5 ? t('wds.' + DAY_KEYS[weekday]) : '';
					},
					cell: function (column, row, weekday) {
						var day = weeks[column][row];
						if (day === null) return null;
						return {
							key: day,
							scope: day + ' ' + t('weekday.' + DAY_KEYS[weekday]),
							total: totals[day] || 0,
						};
					},
				}));
		}

		/**
		 * Activity card body: the weekday × hour rhythm, or one year of days laid
		 * out by week with the months on top. The toggle is the page tab strip, so
		 * it reads as the same control as the 概览/模型/会话 switch above it.
		 *
		 * One wrapper, one width: both views share `uq-centerHeat`, so switching
		 * 周/月 only changes the height of the block — the week's 24 columns are
		 * wide cells, the month's ~53 are narrow ones.
		 * @param props - `{bands, days, timezone}`.
		 * @returns the heatmap element.
		 */
		function ActivityHeatmap(props) {
			var modeState = React.useState(heatModeStored);
			var mode = modeState[0];
			var setMode = modeState[1];
			return h('div', { className: 'uq-centerHeat' },
				h(WeekMonthToggle, {
					id: 'uq-heat',
					label: t('title.heatmap'),
					value: mode,
					onChange: function (next) {
						var chosen = next === 'month' ? 'month' : 'week';
						setMode(chosen);
						heatModeSave(chosen);
					},
					caption: mode === 'week' ? t('heat.weekCaption') : t('heat.monthCaption'),
				}),
				mode === 'week'
					? h(WeekHeat, { bands: props.bands, timezone: props.timezone })
					: h(MonthHeat, { days: props.days, timezone: props.timezone }));
		}

		/**
		 * The usage page.
		 * @param props - slot props plus our injected helpers.
		 * @returns the page element.
		 */
		function UsagePage(props) {
			var snapshot = React.useSyncExternalStore(snapsSubscribe, snapsSnapshot);
			var doc = React.useSyncExternalStore(pricesSubscribe, pricesSnapshot);
			// Every model row is titled by its display name; this only redraws them
			// when the catalog answers.
			useModelCatalog();
			var archiveState = React.useState(archiveStored());
			var archiveMode = archiveState[0];
			var setArchiveMode = archiveState[1];
			// Each table owns its order, and the choice survives leaving the page.
			var modelOrderState = React.useState(modelOrderStored());
			var modelOrder = modelOrderState[0];
			var setModelOrder = modelOrderState[1];
			var sessionOrderState = React.useState(sessionOrderStored());
			var sessionOrder = sessionOrderState[0];
			var setSessionOrder = sessionOrderState[1];
			var switchArchive = function (next) {
				var mode = next === 'exclude' ? 'exclude' : 'include';
				if (mode === archiveMode) return;
				archiveSave(mode);
				setArchiveMode(mode);
				void loadSnapshot(true);
			};
			React.useEffect(function () {
				void loadSnapshot(false);
				var onFocus = function () {
					if (snapsRecord().value === null || Date.now() - snapsRecord().fetchedAt > 15000) void loadSnapshot(true);
				};
				window.addEventListener('focus', onFocus);
				return function () {
					window.removeEventListener('focus', onFocus);
				};
			}, []);
			var openPanel = props.openPanel;
			var snapshotValue = snapshot;
			var derived = React.useMemo(function () {
				if (snapshotValue === null) return null;
				return deriveUsage(snapshotValue, doc);
			}, [snapshotValue, doc]);
			var header = h('header', { className: 'uq-head' },
				h('div', { className: 'uq-headMain' },
					h('h2', { className: 'uq-title' }, t('name')),
					h('p', { className: 'uq-sub' }, t('subtitle'))),
				h('div', { className: 'uq-headActions' },
					tipped(h('span', { className: 'uq-toggle' },
						h('span', { className: 'uq-note' }, archiveMode === 'include' ? t('archive.include') : t('archive.exclude')),
						h(Switch, {
							checked: archiveMode === 'include',
							label: archiveMode === 'include' ? t('archive.include') : t('archive.exclude'),
							onChange: function (next) {
								switchArchive(next === true ? 'include' : 'exclude');
							},
						})), t('tip.archive')),
					snapshotValue !== null ? h(Pill, null, t('label.updated') + ' ' + fmtAge(snapshotValue.generatedAt)) : null,
					snapshotValue !== null && snapshotValue.partial === true
						? h('span', { className: 'uq-warnRow' }, iconAt(IconWarning, 12), t('warn.partial'))
						: null,
					h(Button, {
						variant: 'outline',
						size: 'sm',
						icon: iconAt(IconRefresh, 13),
						onClick: function () {
							void loadSnapshot(true);
						},
					}, t('action.refresh')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						icon: iconAt(IconSettings, 13),
						onClick: function () {
							if (typeof openPanel === 'function') openPanel('usage-quota-prices');
						},
					}, t('action.prices'))));
			var body;
			if (derived === null) {
				body = snapsRecord().error !== null
					? h(Card, { title: t('error.snapshot') }, h('p', { className: 'uq-hint' }, t(snapsRecord().error === 'warn.noSessionQuery' ? 'warn.noSessionQuery' : 'error.snapshot')),
						h(Button, { variant: 'outline', size: 'sm', onClick: function () { void loadSnapshot(true); } }, t('action.refresh')))
					: h(Card, { title: t('name') }, h('div', { className: 'uq-loading' }, h(TextShimmer, { active: true }, t('label.estimating'))));
			} else {
				var totals = snapshotValue.totals || {};
				var total = totals.total || 0;
				var pricedTotal = derived.priced;
				var cacheBase = cacheBaseOf(totals);
				var hitRate = cacheHitOf(totals);
				var kpis = h('div', { className: 'uq-kpis' },
					h(Kpi, {
						label: t('kpi.total'),
						value: fmtTokens(total),
						hint: (totals.requests || 0) + ' ' + t('label.requests'),
						tip: t('tip.total'),
					}),
					h(Kpi, {
						label: t('kpi.uncached'),
						value: fmtTokens(totals.uncachedInput || 0),
						hint: fmtPercent(shareOf(totals.uncachedInput, total)) + ' ' + t('label.share'),
						tip: t('tip.uncached'),
					}),
					h(Kpi, {
						label: t('kpi.output'),
						value: fmtTokens(totals.output || 0),
						hint: fmtPercent(shareOf(totals.output, total)) + ' ' + t('label.share'),
						tip: t('tip.output'),
					}),
					h(Kpi, {
						label: t('kpi.cacheHit'),
						value: fmtPercent(hitRate),
						hint: fmtTokens(totals.cacheRead || 0) + ' / ' + fmtTokens(cacheBase),
						tip: t('tip.cacheHit'),
					}),
					h(Kpi, {
						label: t('kpi.cost'),
						value: pricedTotal > 0 ? fmtMoney(derived.money) : t('label.unpriced'),
						tone: pricedTotal > 0 ? undefined : 'muted',
						hint: t('label.priced') + ' ' + pricedTotal + ' / ' + (totals.models || 0),
						tip: t('tip.cost'),
					}),
					h(Kpi, {
						label: t('kpi.sessions'),
						value: (totals.sessions || 0) + ' / ' + (totals.models || 0),
						tip: t('tip.sessions'),
					}));
				var warnings = [];
				if (snapshotValue.partial === true) warnings.push(t('warn.partial'));
				if (derived.partialMoney) warnings.push(t('warn.omitted'));
				var composition = h(Card, {
					title: t('col.model'),
					aside: fmtTokens(total) + ' ' + t('label.tokens'),
				}, h(ModelComposition, { data: derived.models, total: total }));
				var providers = providerRows(derived.models);
				// One control per card, each ordering only its own table: 「按时间」 uses
				// that row's own clock — a model's last use, a session's last activity —
				// and 「按 token」 uses its token total.
				var modelSort = { key: modelOrder === 'time' ? 'first' : 'tokens', dir: -1 };
				var sessionSort = { key: sessionOrder === 'time' ? 'first' : 'tokens', dir: -1 };
				body = h(React.Fragment, null,
					kpis,
					warnings.length > 0 ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, warnings.map(function (text) {
						return h('div', { key: text, className: 'uq-warnRow' }, iconAt(IconWarning, 12), text);
					})) : null,
					composition,
					h('div', { className: 'uq-cols' },
						h(PagedCard, {
							title: t('title.byModel'),
							unit: t('label.model'),
							empty: t('empty.models'),
							first: t('col.model'),
							actions: h(OrderTabs, {
								id: 'uq-order-model',
								value: modelOrder,
								onChange: function (next) {
									var mode = next === 'time' ? 'time' : 'tokens';
									setModelOrder(mode);
									modelOrderSave(mode);
								},
							}),
							className: 'uq-rows',
							rows: derived.models,
							keyOf: function (row) {
								return row.model.key;
							},
							// 「按时间」 is this model's last use; 「按 token」 is what it spent.
							sort: modelSort,
							sorts: {
								first: function (row) {
									return row.model.lastAt === undefined ? null : row.model.lastAt;
								},
								tokens: function (row) {
									return row.model.total || 0;
								},
							},
							renderRow: function (row) {
								return h(ModelRow, { key: row.model.key, rowKey: row.model.key, row: row, total: total });
							},
						}),
						h(PagedCard, {
							title: t('title.bySession'),
							unit: t('label.session'),
							empty: t('empty.sessions'),
							first: t('col.session'),
							actions: h(OrderTabs, {
								id: 'uq-order-session',
								value: sessionOrder,
								onChange: function (next) {
									var mode = next === 'time' ? 'time' : 'tokens';
									setSessionOrder(mode);
									sessionOrderSave(mode);
								},
							}),
							className: 'uq-list',
							rows: derived.sessions,
							keyOf: function (row) {
								return row.session.sessionId;
							},
							// 「按时间」 is this session's last activity; 「按 token」 is what it spent.
							sort: sessionSort,
							sorts: {
								first: function (row) {
									return row.session.updatedAt === undefined ? null : row.session.updatedAt;
								},
								tokens: function (row) {
									return row.session.total || 0;
								},
							},
							renderRow: function (row) {
								return h(SessionRow, {
									key: row.session.sessionId,
									rowKey: row.session.sessionId,
									row: row,
									total: total,
									colors: derived.colors,
									priceModels: doc !== null && doc !== undefined ? doc.models || {} : {},
								});
							},
						})),
					h(ProviderCard, { rows: providers, total: total }),
					h(Card, { title: t('title.heatmap'), note: t('desc.heatmap') },
						h(ActivityHeatmap, {
							bands: derived.bands,
							days: snapshotValue.days || [],
							timezone: snapshotValue.timezone === undefined ? null : snapshotValue.timezone,
						})),
					h(Card, { title: t('title.daily'), note: t('desc.daily') + zoneNote(snapshotValue.timezone) },
						h(ModelDayChart, {
							models: derived.models,
							totals: snapshotValue.days || [],
							timezone: snapshotValue.timezone === undefined ? null : snapshotValue.timezone,
						})));
			}
			return h('div', { className: 'uq-page' },
				h('div', { className: 'uq-wrap' }, header, body));
		}
		//#endregion


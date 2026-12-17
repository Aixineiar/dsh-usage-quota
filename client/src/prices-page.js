		//#region price page
		/**
		 * Weekday selector: the host's own buttons, so the chips are the same
		 * rounded rectangle as every other action on the page — no bespoke styling.
		 * @param props - `{days, onChange}`.
		 * @returns the chip row.
		 */
		function DayPicker(props) {
			var days = Array.isArray(props.days) ? props.days : [];
			var toggle = function (index) {
				var next = days.slice();
				var position = next.indexOf(index);
				if (position === -1) next.push(index);
				else next.splice(position, 1);
				next.sort();
				props.onChange(next);
			};
			var all = days.length === 0;
			return h('div', { className: 'uq-daysPick' },
				h(Button, {
					size: 'sm',
					variant: all ? 'primary' : 'outline',
					onClick: function () {
						props.onChange([]);
					},
				}, t('label.allDays')),
				WEEK_ORDER.map(function (index) {
					var key = DAY_KEYS[index];
					return h(Button, {
						key: key,
						size: 'sm',
						variant: days.indexOf(index) !== -1 ? 'primary' : 'outline',
						onClick: function () {
							toggle(index);
						},
					}, t('day.' + key));
				}));
		}

		/**
		 * The three rate inputs of one period or of the all-day template.
		 * @param props - `{values, className, onChange(field, text)}`.
		 * @returns the rate row.
		 */
		function RateFields(props) {
			return h('div', { className: 'uq-rateGrid' }, RATE_KEYS.map(function (field) {
				return h('div', { key: field, className: 'uq-rateItem' },
					h('span', { className: 'uq-rateLabel' }, t('th.rate.' + field)),
					h(Input, {
						className: 'uq-input ' + (props.className || 'uq-numSmall'),
						value: props.values[field],
						inputMode: 'decimal',
						placeholder: '0',
						'aria-label': t('th.rate.' + field),
						onChange: function (event) {
							props.onChange(field, event.target.value);
						},
					}));
			}));
		}

		/**
		 * One period editor row.
		 * @param props - `{period, index, invalid, error, onChange, onRemove}`.
		 * @returns the row element.
		 */
		function PeriodRow(props) {
			var period = props.period;
			var update = function (patch) {
				var next = {};
				for (var key in period) {
					if (Object.prototype.hasOwnProperty.call(period, key)) next[key] = period[key];
				}
				for (var patchKey in patch) {
					if (Object.prototype.hasOwnProperty.call(patch, patchKey)) next[patchKey] = patch[patchKey];
				}
				props.onChange(next);
			};
			return h('div', { className: 'uq-period', 'data-invalid': props.invalid ? '1' : undefined },
				h('div', { className: 'uq-periodTop' },
					h(Input, {
						className: 'uq-input uq-periodName',
						value: period.label,
						placeholder: t('th.period') + ' ' + (props.index + 1),
						'aria-label': t('th.period') + ' ' + (props.index + 1),
						onChange: function (event) {
							update({ label: event.target.value });
						},
					}),
					h(DayPicker, {
						days: period.days,
						onChange: function (days) {
							update({ days: days });
						},
					}),
					h(Button, {
						variant: 'ghost',
						size: 'sm',
						icon: iconAt(IconTrash, 12),
						onClick: props.onRemove,
						'aria-label': t('action.delete') + ' ' + (props.index + 1),
						title: t('action.delete'),
					})),
				h('div', { className: 'uq-inline' },
					h(Checkbox, {
						checked: period.allDay === true,
						label: t('label.allDay'),
						onChange: function (checked) {
							update({ allDay: checked });
						},
					}),
					period.allDay ? null : h(Input, {
						className: 'uq-input uq-time',
						value: period.start,
						placeholder: '09:00',
						'aria-label': t('th.period') + ' ' + (props.index + 1) + ' ' + t('th.start'),
						onChange: function (event) {
							update({ start: event.target.value });
						},
					}),
					period.allDay ? null : h('span', { className: 'uq-hint' }, '→'),
					period.allDay ? null : h(Input, {
						className: 'uq-input uq-time',
						value: period.end,
						placeholder: '18:00',
						'aria-label': t('th.period') + ' ' + (props.index + 1) + ' ' + t('th.end'),
						onChange: function (event) {
							update({ end: event.target.value });
						},
					})),
				h(RateFields, {
					values: period,
					onChange: function (field, text) {
						update({ [field]: text });
					},
				}),
				props.error === undefined ? null : h('span', { className: 'uq-error' }, props.error));
		}

		/**
		 * The period list of one model, with each row's error message resolved from
		 * the document-wide validation result.
		 * @param props - `{periods, errorFor, onChange, onRemove}` where
		 * `errorFor(index)` returns an error text or `undefined`.
		 * @returns the list element.
		 */
		function PeriodEditor(props) {
			var periods = Array.isArray(props.periods) ? props.periods : [];
			return h('div', { className: 'uq-periods' }, periods.map(function (period, index) {
				return h(PeriodRow, {
					key: period.id,
					period: period,
					index: index,
					invalid: props.errorFor(index) !== undefined,
					error: props.errorFor(index),
					onChange: function (next) {
						props.onChange(index, next);
					},
					onRemove: function () {
						props.onRemove(index);
					},
				});
			}));
		}

		/**
		 * Week coverage grid for one draft entry: which period prices which hour.
		 * @param props - `{periods}`.
		 * @returns the grid element.
		 */
		function WeekGrid(props) {
			var periods = Array.isArray(props.periods) ? props.periods : [];
			var rows = WEEK_ORDER.map(function (weekday) {
				var cells = [];
				for (var hour = 0; hour < 24; hour += 1) {
					var found = -1;
					for (var index = 0; index < periods.length; index += 1) {
						if (periodCovers(periods[index], weekday, hour)) {
							found = index;
							break;
						}
					}
					var label = (periods[found] === undefined ? '' : (periods[found].label || t('th.period') + ' ' + (found + 1))) + ' '
						+ t('day.' + DAY_KEYS[weekday]) + ' ' + String(hour).padStart(2, '0') + ':00';
					cells.push(h(React.Fragment, { key: hour },
						tipped(h('div', {
							className: 'uq-cell',
							style: { background: found === -1 ? undefined : SERIES[found % SERIES.length], opacity: found === -1 ? 0.5 : 1 },
							// Reachable without a mouse: the coverage grid is the only
							// place a period's hours are spelled out.
							tabIndex: 0,
							role: 'img',
							'aria-label': (found === -1 ? t('label.uncovered') : label) + ' · ' + (found === -1 ? t('label.noCharge') : periodRangeText(periods[found])),
						}), label)));
				}
				return h(React.Fragment, { key: weekday },
					h('div', { className: 'uq-weekDay' }, t('day.' + DAY_KEYS[weekday])),
					cells);
			});
			var ticks = [0, 1, 2, 3, 4, 5, 6, 7].map(function (step) {
				var hour = step * 3;
				return h('div', { key: 't' + hour, className: 'uq-weekHead', style: { gridColumn: String(hour + 2) + ' / span 3' } }, String(hour).padStart(2, '0'));
			});
			return h('div', null,
				h('div', { className: 'uq-week', role: 'group', 'aria-label': t('label.preview') },
					h('div', null),
					ticks,
					rows),
				h('div', { className: 'uq-weekLegend' },
					periods.map(function (period, index) {
						return h('span', { key: period.id || 'legend' + index, className: 'uq-legendItem' },
							h('span', { className: 'uq-legendSwatch', style: { background: SERIES[index % SERIES.length] } }),
							h('span', { className: 'uq-overflow' },
								(period.label || t('th.period') + ' ' + (index + 1)) + ' · ' + periodRangeText(period)));
					}),
					h('span', { className: 'uq-legendItem' },
						h('span', { className: 'uq-legendSwatch uq-legendSwatchOff' }),
						h('span', null, t('label.uncovered') + ' · ' + t('label.noCharge')))));
		}

		/**
		 * The price draft: a detached editable copy of the document plus the edits
		 * the editor is allowed to make.
		 *
		 * It is a hook rather than page state so the editing rules — clone on a new
		 * document, replace one entry immutably, switch a pricing template, apply
		 * one entry to every model — are one testable unit instead of twelve inline
		 * closures inside a 560-line component.
		 * @param doc - the stored price document.
		 * @returns the draft state and its operations.
		 */
		function usePriceDraft(doc) {
			var savedDraft = React.useMemo(function () {
				return cloneDraft(doc);
			}, [doc]);
			var draftState = React.useState(savedDraft);
			var draft = draftState[0];
			var setDraft = draftState[1];
			React.useEffect(function () {
				setDraft(savedDraft);
			}, [savedDraft]);
			var dirty = draft !== null && savedDraft !== null && JSON.stringify(draft) !== JSON.stringify(savedDraft);
			var validation = draft === null ? { ok: true } : validateDraft(draft);

			/** @param key - route key. @returns the draft entry, or `undefined`. */
			function entryFor(key) {
				if (draft === null || draft === undefined || draft.models === null || draft.models === undefined) return undefined;
				return draft.models[key];
			}

			/**
			 * Replace one model entry in the draft.
			 * @param key - route key.
			 * @param entry - the next entry.
			 */
			function setEntry(key, entry) {
				if (draft === null) return;
				var models = {};
				for (var existing in draft.models) {
					if (Object.prototype.hasOwnProperty.call(draft.models, existing)) models[existing] = draft.models[existing];
				}
				models[key] = entry;
				setDraft({ version: draft.version, currency: draft.currency, unit: draft.unit, models: models });
			}

			/**
			 * Replace the whole model map — the bulk edits (apply to all, clear one).
			 * @param models - the next map.
			 */
			function replaceModels(models) {
				if (draft === null) return;
				setDraft({ version: draft.version, currency: draft.currency, unit: draft.unit, models: models });
			}

			/**
			 * Drop one model from the draft.
			 * @param key - route key.
			 */
			function removeModel(key) {
				if (draft === null) return;
				var models = {};
				for (var existing in draft.models) {
					if (!Object.prototype.hasOwnProperty.call(draft.models, existing)) continue;
					if (existing === key) continue;
					models[existing] = draft.models[existing];
				}
				replaceModels(models);
			}

			/**
			 * Read one entry, creating an empty one in the draft when absent.
			 * @param key - route key.
			 * @returns the entry.
			 */
			function ensureEntry(key) {
				var current = entryFor(key);
				if (current !== undefined) return current;
				var created = cloneEntry(null);
				setEntry(key, created);
				return created;
			}

			/**
			 * Patch fields of one entry.
			 * @param key - route key.
			 * @param patch - fields to replace.
			 */
			function updateEntry(key, patch) {
				var current = entryFor(key) || cloneEntry(null);
				var next = { default: current.default, periods: current.periods };
				for (var field in patch) {
					if (Object.prototype.hasOwnProperty.call(patch, field)) next[field] = patch[field];
				}
				setEntry(key, next);
			}

			/**
			 * Rebuild the draft from the saved document.
			 */
			function reset() {
				setDraft(savedDraft);
			}

			/**
			 * Declare the document's currency; rates keep their numbers.
			 * @param code - `CNY` or `USD`.
			 */
			function setCurrency(code) {
				if (draft === null) return;
				var next = normalizeCurrency(code);
				if (next === '' || next === draft.currency) return;
				setDraft({ version: draft.version, currency: next, unit: draft.unit, models: draft.models });
			}

			return {
				draft: draft,
				savedDraft: savedDraft,
				dirty: dirty,
				validation: validation,
				entryFor: entryFor,
				setEntry: setEntry,
				ensureEntry: ensureEntry,
				updateEntry: updateEntry,
				replaceModels: replaceModels,
				removeModel: removeModel,
				reset: reset,
				setCurrency: setCurrency,
			};
		}

		/**
		 * The model list on the left of the price page: every model the corpus
		 * reported, every model the document prices, and every model the draft
		 * added — one row each, most-used first.
		 * @param props - `{items, activeKey, pricedOf, onSelect, footer, note}`.
		 * @returns the card element.
		 */
		function PriceModelList(props) {
			var items = Array.isArray(props.items) ? props.items : [];
			var rows = items.map(function (item) {
				var active = item.key === props.activeKey;
				var usageText = item.total > 0 ? fmtTokens(item.total) : t('label.noUsageForModel');
				var label = modelLabelOf(item.provider, item.model);
				return h('li', { key: item.key },
					h(Button, {
						variant: 'ghost',
						size: 'sm',
						className: 'uq-sideRow',
						'data-active': active ? '1' : undefined,
						'aria-current': active ? 'true' : undefined,
						onClick: function () {
							props.onSelect(item.key);
						},
					},
						h('span', { className: 'uq-sideRowName' },
							// `ongoing` is the host's spinning ring, not a settled state:
							// a priced model is `done`, an unpriced one still warns.
							h(StateDot, { state: props.pricedOf(item.key) ? 'done' : 'warning' }),
							tipped(h('span', { className: 'uq-sideRowModel' }, label), modelHintOf(item.provider, item.model))),
						h('span', { className: 'uq-sideRowMeta' }, item.provider + ' · ' + usageText)));
			});
			var body = items.length === 0
				? h(Empty, { text: t('empty.models') })
				: h('div', { className: 'uq-sideList' }, h('ul', { className: 'uq-plainList' }, rows));
			return h('div', { className: 'uq-card' },
				h('div', { className: 'uq-cardHead' },
					h('h3', { className: 'uq-cardTitle' }, t('col.model')),
					h('span', { className: 'uq-cardAside' }, String(items.length))),
				h('p', { className: 'uq-cardNote' }, props.note === undefined ? t('desc.models') : props.note),
				body,
				props.footer);
		}

		/**
		 * The price page: model list plus the schedule editor.
		 * @param props - slot props plus `openPanel`.
		 * @returns the page element.
		 */
		function PricesPage(props) {
			var snapshot = React.useSyncExternalStore(snapsSubscribe, snapsSnapshot);
			var doc = React.useSyncExternalStore(pricesSubscribe, pricesSnapshot);
			var prices = React.useSyncExternalStore(pricesSubscribe, pricesRecord);
			// The model this page opens on survives leaving the page.
			var storedModel = pricesModelStored();
			var selectedState = React.useState(storedModel === '' ? null : storedModel);
			var selected = selectedState[0];
			var setSelected = selectedState[1];
			// Deleting a row is a draft edit, never a corpus edit: the saved document
			// still names the model until the next save, so this visit keeps the row
			// away instead of asking the file again on every render.
			var hiddenState = React.useState([]);
			var hidden = hiddenState[0];
			var setHidden = hiddenState[1];
			// A delete that would throw a price away asks once; one that throws only an
			// empty draft row does not.
			var confirmState = React.useState(null);
			var confirmKey = confirmState[0];
			var setConfirmKey = confirmState[1];
			/** Select a model, and remember it for the next visit. */
			var chooseModel = function (key) {
				setSelected(key);
				pricesModelSave(key);
				// A pending confirmation belongs to the model it was asked about.
				setConfirmKey(null);
			};
			/**
			 * Add or drop one route in this visit's hide list.
			 * @param key - route key.
			 * @param hide - `true` to leave it out of the list, `false` to bring it back.
			 */
			var markHidden = function (key, hide) {
				var present = hidden.indexOf(key) !== -1;
				if (present === hide) return;
				var next = hidden.filter(function (item) {
					return item !== key;
				});
				if (hide) next.push(key);
				setHidden(next);
			};
			/** Drop the draft entry and keep the row out of the list. */
			var removeFromList = function (key) {
				if (key === null) return;
				draftActions.removeModel(key);
				markHidden(key, true);
			};
			/**
			 * Whether deleting this route would throw a price away — the only case that
			 * is worth a confirmation.
			 * @param key - route key.
			 * @returns whether a price, saved or drafted, would go with it.
			 */
			var wouldDropPrice = function (key) {
				if (pricedOf(key)) return true;
				var saved = doc !== null && doc !== undefined && doc.models !== null && doc.models !== undefined ? doc.models[key] : undefined;
				return saved !== undefined && saved !== null && hasPrice(saved) === true;
			};
			/**
			 * The editor's delete: immediate when nothing but an empty row would go.
			 * @param key - route key.
			 */
			var requestRemove = function (key) {
				if (key === null) return;
				if (!wouldDropPrice(key)) {
					removeFromList(key);
					return;
				}
				setConfirmKey(key);
			};
			/** The confirmation: delete the row the prompt was asked about. */
			var confirmRemove = function () {
				if (confirmKey === null) return;
				removeFromList(confirmKey);
				setConfirmKey(null);
			};
			var statusState = React.useState(null);
			var status = statusState[0];
			var setStatus = statusState[1];
			var addOpenState = React.useState(false);
			var addOpen = addOpenState[0];
			var setAddOpen = addOpenState[1];
			var addProviderState = React.useState('');
			var addProvider = addProviderState[0];
			var setAddProvider = addProviderState[1];
			var addRouteState = React.useState('');
			var addRoute = addRouteState[0];
			var setAddRoute = addRouteState[1];
			var catalogView = React.useSyncExternalStore(catalogSubscribe, catalogSnapshot);
			var settingsView = React.useSyncExternalStore(settingsSubscribe, settingsSnapshot);
			var menuState = React.useState(false);
			var menuOpen = menuState[0];
			var setMenuOpen = menuState[1];
			var draftActions = usePriceDraft(doc);
			var draft = draftActions.draft;
			React.useEffect(function () {
				void loadSnapshot(false);
				// A failed read must be retried: a draft built from the local cache
				// would otherwise overwrite the real file on the next save.
				if (pricesRecord().loaded !== true
					&& pricesRecord().status !== 'loading' && pricesRecord().status !== 'saving') void loadPrices();
				if (catalogRecord().value === null && catalogRecord().loading !== true) void loadModels(false);
			}, []);
			var modelList = React.useMemo(function () {
				var list = [];
				var seen = {};
				var usage = snapshot !== null && Array.isArray(snapshot.models) ? snapshot.models : [];
				usage.forEach(function (model) {
					seen[model.key] = true;
					list.push({ key: model.key, provider: model.provider, model: model.model, total: model.total, requests: model.requests, sessions: model.sessions });
				});
				var priced = doc !== null && doc !== undefined && doc.models !== null && typeof doc.models === 'object' ? doc.models : {};
				Object.keys(priced).forEach(function (key) {
					if (seen[key] === true) return;
					seen[key] = true;
					var parts = key.split('\u0000');
					list.push({ key: key, provider: parts[0] || '', model: parts[1] || key, total: 0, requests: 0, sessions: 0 });
				});
				var extra = draft !== null && draft !== undefined && draft.models !== null ? draft.models : {};
				Object.keys(extra).forEach(function (key) {
					if (seen[key] === true) return;
					seen[key] = true;
					var parts = key.split('\u0000');
					list.push({ key: key, provider: parts[0] || '', model: parts[1] || key, total: 0, requests: 0, sessions: 0 });
				});
				list.sort(function (left, right) {
					return (right.total || 0) - (left.total || 0) || left.model.localeCompare(right.model);
				});
				return list.filter(function (item) {
					return hidden.indexOf(item.key) === -1;
				});
			}, [snapshot, doc, draft, hidden]);
			var activeKey = selected;
			// A remembered model that has left the corpus falls back to the first row
			// instead of opening an empty editor.
			var knownSelection = activeKey !== null && modelList.some(function (item) {
				return item.key === activeKey;
			});
			if (!knownSelection) activeKey = modelList.length > 0 ? modelList[0].key : null;
			var activeEntry = draft !== null && draft !== undefined && draft.models !== null ? draft.models[activeKey] : undefined;
			var savedEntry = doc !== null && doc !== undefined && doc.models !== null ? doc.models[activeKey] : undefined;
			var validation = draftActions.validation;
			var pricedOf = function (key) {
				var entry = draft !== null && draft !== undefined && draft.models !== null ? draft.models[key] : undefined;
				if (entry === undefined) return false;
				return hasPrice(entry) === true || (entry.periods || []).some(function (period) {
					return hasPrice({ default: period, periods: [] });
				});
			};
			/**
			 * Sum the hour bands of one model across every session, then price them
			 * under one entry — the draft and the saved document each get their own
			 * number so the editor can show both.
			 * @param key - route key.
			 * @param entry - price entry, or `null`.
			 * @returns the amount, or `null` when there is nothing to price.
			 */
			var estimateOf = function (key, entry) {
				if (entry === null || entry === undefined || snapshot === null || !hasPrice(entry)) return null;
				var aggregated = {};
				(snapshot.sessions || []).forEach(function (session) {
					session.models.forEach(function (model) {
						if (model.key !== key) return;
						if (model.bands === null || model.bands === undefined) return;
						mergeBands(aggregated, model.bands);
					});
				});
				if (Object.keys(aggregated).length === 0) return null;
				var numeric = {
					default: numericRates(entry.default),
					periods: (entry.periods || []).map(function (period) {
						return Object.assign({}, period, numericRates(period));
					}),
				};
				return costOfBands(aggregated, numeric);
			};
			var draftEstimate = activeEntry === undefined ? null : estimateOf(activeKey, activeEntry);
			var savedEstimate = estimateOf(activeKey, savedEntry);
			var addPeriod = function () {
				var current = draftActions.ensureEntry(activeKey);
				var periods = Array.isArray(current.periods) ? current.periods.slice() : [];
				periods.push({
					id: 'p' + (periods.length + 1) + '-' + Date.now().toString(36).slice(-4),
					label: '',
					days: [],
					allDay: false,
					start: '09:00',
					end: '18:00',
					input: '',
					output: '',
					cacheRead: '',
				});
				draftActions.updateEntry(activeKey, { periods: periods });
			};
			var removePeriod = function (index) {
				var current = draftActions.ensureEntry(activeKey);
				var periods = current.periods.slice();
				periods.splice(index, 1);
				draftActions.updateEntry(activeKey, { periods: periods });
			};
			var changePeriod = function (index, next) {
				var current = draftActions.ensureEntry(activeKey);
				var periods = current.periods.slice();
				periods[index] = next;
				draftActions.updateEntry(activeKey, { periods: periods });
			};
			/**
			 * Switch the price shape of the selected model. A template replaces the
			 * period list in place — the editor below is the whole form, nothing is
			 * opened — and the current rate is carried into every new period so a
			 * switch never silently drops the numbers already typed.
			 * @param kind - `'allday'`, `'peak'`, `'weekday'`, or `'custom'`.
			 */
			var setMode = function (kind) {
				// `custom` is not a template: it names the shape the user already
				// has, so picking it must not rebuild the periods.
				if (kind === 'custom') return;
				var current = draftActions.ensureEntry(activeKey);
				// Re-clicking the active mode must not rebuild the periods: that
				// would overwrite the per-period rates the user just typed.
				if (modeOf(current.periods) === kind) return;
				var periods = Array.isArray(current.periods) ? current.periods : [];
				var seed = periods.length > 0 ? periods[0] : null;
				if (kind === 'weekday') {
					draftActions.updateEntry(activeKey, {
						periods: [
							draftPeriod('weekday', t('label.weekdays'), [1, 2, 3, 4, 5], true, '00:00', '24:00', seed),
							draftPeriod('weekend', t('label.weekend'), [0, 6], true, '00:00', '24:00', seed),
						],
					});
					return;
				}
				if (kind === 'peak') {
					draftActions.updateEntry(activeKey, {
						periods: [
							draftPeriod('peak', t('period.peak'), [1, 2, 3, 4, 5], false, '09:00', '18:00', seed),
							draftPeriod('offpeak', t('period.offpeak'), [], false, '18:00', '09:00', seed),
						],
					});
					return;
				}
				draftActions.updateEntry(activeKey, {
					periods: [draftPeriod('allday', t('label.allDay'), [], true, '00:00', '24:00', seed)],
				});
			};
			var copyToAll = function () {
				if (draft === null || activeEntry === undefined) return;
				var template = {
					default: {
						input: activeEntry.default.input,
						output: activeEntry.default.output,
						cacheRead: activeEntry.default.cacheRead,
					},
					periods: activeEntry.periods.map(function (period) {
						var copy = {};
						for (var field in period) {
							if (Object.prototype.hasOwnProperty.call(period, field)) copy[field] = period[field];
						}
						copy.days = Array.isArray(period.days) ? period.days.slice() : [];
						return copy;
					}),
				};
				var keys = {};
				modelList.forEach(function (item) {
					keys[item.key] = true;
				});
				var existing = draft.models === null || draft.models === undefined ? {} : draft.models;
				Object.keys(existing).forEach(function (key) {
					keys[key] = true;
				});
				var models = {};
				Object.keys(keys).forEach(function (key) {
					if (key === activeKey && existing[key] !== undefined) {
						models[key] = existing[key];
						return;
					}
					models[key] = {
						default: { input: template.default.input, output: template.default.output, cacheRead: template.default.cacheRead },
						periods: template.periods.map(function (period) {
							return Object.assign({}, period);
						}),
					};
				});
				draftActions.replaceModels(models);
			};
			var save = async function () {
				if (draft === null) return;
				if (pricesRecord().loaded !== true) {
					setStatus({ tone: 'error', text: t('tip.saveBlocked') });
					return;
				}
				var check = validateDraft(draft);
				if (check.ok !== true) {
					setStatus({ tone: 'error', text: t(check.error) });
					return;
				}
				setStatus({ tone: 'pending', text: t('label.estimating') });
				var result = await savePrices(draftPayload(draft));
				if (result.ok === true) {
					setStatus({ tone: 'ok', text: t('label.savedAt') });
					void loadSnapshot(true);
				} else {
					setStatus({ tone: 'error', text: t('error.save') + (result.error === undefined ? '' : ' · ' + String(result.error)) });
				}
			};
			var commitAddModel = function () {
				var provider = addProvider.trim();
				var route = addRoute.trim();
				if (provider === '' || route === '') return;
				var key = routeKeyOf(provider, route);
				if (draftActions.entryFor(key) === undefined) draftActions.setEntry(key, cloneEntry(null));
				markHidden(key, false);
				chooseModel(key);
				setAddOpen(false);
				setAddProvider('');
				setAddRoute('');
				setStatus({ tone: 'ok', text: provider + ' / ' + route });
			};
			var registeredModels = catalogView.value !== null && catalogView.value !== undefined && Array.isArray(catalogView.value.models)
				? catalogView.value.models
				: [];
			var menuItems = [{ type: 'label', id: 'uq-models-head', text: t('label.registered') }];
			if (catalogView.loading === true && registeredModels.length === 0) {
				menuItems.push({ type: 'label', id: 'uq-models-loading', text: t('label.modelsLoading') });
			} else if (registeredModels.length === 0) {
				menuItems.push({
					type: 'label',
					id: 'uq-models-empty',
					text: catalogView.error === null ? t('label.modelsEmpty') : t('error.models'),
				});
			}
			registeredModels.forEach(function (item) {
				var providerLabel = typeof item.providerName === 'string' && item.providerName !== '' ? item.providerName : item.provider;
				var modelLabel = typeof item.label === 'string' && item.label !== '' ? item.label : item.model;
				menuItems.push({
					id: routeKeyOf(item.provider, item.model),
					// The picker names models the way the composer does; the route a
					// price entry is keyed by stays visible in the row's hint.
					label: modelLabel + ' — ' + providerLabel,
				});
			});
			menuItems.push({ type: 'separator', id: 'uq-models-sep' });
			menuItems.push({ id: '__manual__', label: t('action.manualModel') });
			var handleMenuSelect = function (id) {
				setMenuOpen(false);
				if (id === '__manual__') {
					setAddOpen(true);
					return;
				}
				if (draftActions.entryFor(id) === undefined) draftActions.setEntry(id, cloneEntry(null));
				// A route picked on purpose comes back even if it was removed earlier.
				markHidden(id, false);
				chooseModel(id);
			};
			// The host Menu renders its trigger as the first child of its root span
			// (`anchor` is a React element, not a DOM node), so the button lives here.
			var menuTrigger = h(Button, {
				variant: 'outline',
				size: 'sm',
				icon: iconAt(IconPlus, 12),
				onClick: function () {
					if (catalogRecord().value === null && catalogRecord().loading !== true) void loadModels(false);
					setMenuOpen(!menuOpen);
				},
			}, t('action.chooseModel'));
			var menuFallback = h(Button, {
				variant: 'outline',
				size: 'sm',
				icon: iconAt(IconPlus, 12),
				onClick: function () {
					setAddOpen(true);
				},
			}, t('action.manualModel'));
			var menuNode = Menu === null
				? menuFallback
				: h(Boundary, { fallback: menuFallback }, h(Menu, {
					open: menuOpen,
					anchor: menuTrigger,
					items: menuItems,
					selectedId: activeKey,
					align: 'start',
					portal: true,
					onSelect: handleMenuSelect,
					onClose: function () {
						setMenuOpen(false);
					},
				}));
			var scopeControl = h(Tabs, {
				id: 'uq-scope',
				label: t('label.scope'),
				value: settingsView.scope === 'total' ? 'total' : 'session',
				items: [
					{ value: 'session', label: t('scope.session') },
					{ value: 'total', label: t('scope.total') },
				],
				onChange: function (next) {
					setScope(next);
				},
			});
			var currencyControl = h(Tabs, {
				id: 'uq-currency',
				label: t('label.currencyCode'),
				value: draft === null ? DEFAULT_CURRENCY : codeOf(draft),
				items: SUPPORTED_CURRENCIES.map(function (code) {
					return { value: code, label: currencySymbol(code) + ' ' + code };
				}),
				onChange: function (next) {
					draftActions.setCurrency(next);
				},
			});
			var settingsCard = h('section', { className: 'uq-card' },
				h('div', { className: 'uq-cardHead' },
					h('h3', { className: 'uq-cardTitle' }, t('label.scope')),
					h('span', { className: 'uq-cardAside' }, t('label.showing') + ' ' + (settingsView.scope === 'total' ? t('scope.total') : t('scope.session')))),
				h('div', { className: 'uq-split' },
					h(Boundary, { fallback: null }, scopeControl),
					h('span', { className: 'uq-note uq-grow' }, t('note.scope'))),
				h('div', { className: 'uq-split' },
					h('span', { className: 'uq-fieldLabel' }, t('label.currencyCode')),
					h(Boundary, { fallback: null }, currencyControl),
					h('span', { className: 'uq-note uq-grow' }, t('label.currency'))));
			// The save button stays inert until a document has really been read: a
			// draft painted from the local cache would otherwise replace the file.
			var canSave = prices.loaded === true && draftActions.dirty === true;
			var saveButton = h(Button, {
				variant: 'primary',
				size: 'sm',
				icon: iconAt(IconCheck, 13),
				disabled: canSave !== true,
				onClick: function () {
					void save();
				},
			}, t('action.save'));
			var header = h('header', { className: 'uq-head' },
				h('div', { className: 'uq-headMain' },
					h('h2', { className: 'uq-title' }, t('title.settings')),
					h('p', { className: 'uq-sub' }, t('desc.periods') + zoneNote(priceZone(snapshot)))),
				h('div', { className: 'uq-headActions' },
					h(Button, {
						variant: 'outline',
						size: 'sm',
						icon: iconAt(IconChevronLeft, 13),
						onClick: function () {
							if (typeof props.openPanel === 'function') props.openPanel('usage-quota');
						},
					}, t('action.back')),
					prices.loaded === true ? saveButton : tipped(saveButton, t('tip.saveBlocked')),
					h(Button, {
						variant: 'outline',
						size: 'sm',
						disabled: draftActions.dirty !== true,
						onClick: function () {
							draftActions.reset();
							setStatus(null);
						},
					}, t('action.reset'))));
			// A save or reset result is an event, not a page state: the host's Toast
			// carries it and dismisses itself. A failed price read is page state and
			// stays inline, where it can be read again.
			var banner = null;
			if (pricesRecord().error !== null) {
				var priceFile = pricesRecord().file;
				banner = h('div', { className: 'uq-error' },
					t(pricesRecord().error)
					+ (priceFile === null || priceFile === undefined ? '' : ' · ' + priceFile)
					// A read failure is also why saving stays disabled; say it here,
					// because a disabled button cannot be hovered for its tooltip.
					+ (prices.loaded === true ? '' : ' · ' + t('tip.saveBlocked')));
			}
			var notice = null;
			if (status !== null && Toast !== null) {
				notice = h(Toast, {
					text: status.text,
					tone: status.tone === 'ok' ? 'success' : undefined,
					icon: status.tone === 'error' ? iconAt(IconWarning, 16) : undefined,
					holdMs: status.tone === 'error' ? 6000 : 3000,
					onDone: function () {
						setStatus(null);
					},
				});
			} else if (status !== null) {
				banner = h('div', { className: status.tone === 'error' ? 'uq-error' : 'uq-hint' }, status.text);
			}
			var addControls = h('div', { className: 'uq-inline', style: { marginTop: '8px' } },
				addOpen
					? h(React.Fragment, null,
						h(Input, {
							className: 'uq-input uq-num',
							value: addProvider,
							placeholder: 'provider',
							'aria-label': 'provider',
							onChange: function (event) {
								setAddProvider(event.target.value);
							},
						}),
						h(Input, {
							className: 'uq-input uq-num',
							value: addRoute,
							placeholder: 'model',
							'aria-label': 'model',
							onChange: function (event) {
								setAddRoute(event.target.value);
							},
						}),
						h(Button, { variant: 'primary', size: 'sm', onClick: commitAddModel }, t('action.addModel')),
						h(Button, {
							variant: 'ghost',
							size: 'sm',
							onClick: function () {
								setAddOpen(false);
								setAddProvider('');
								setAddRoute('');
							},
						}, t('action.close')))
					: menuNode);
			var left = h(PriceModelList, {
				items: modelList,
				activeKey: activeKey,
				pricedOf: pricedOf,
				onSelect: chooseModel,
				// A provider that answered with no models makes the picker
				// incomplete; saying so is the only use of the catalog's flag.
				note: t('desc.models') + (catalogView.value !== null && catalogView.value !== undefined
					&& catalogView.value.partial === true ? ' · ' + t('label.modelsPartial') : ''),
				footer: addControls,
			});
			var editor;
			if (activeKey === null) editor = h('div', { className: 'uq-card' }, h(Empty, { text: t('empty.selection') }));
			else {
				var entry = activeEntry === undefined ? cloneEntry(null) : activeEntry;
				var entryMode = modeOf(entry.periods);
				// The editor is titled by display name; the route a price entry is
				// keyed by stays one hover away.
				var activeParts = activeKey.split('\u0000');
				var activeProvider = activeParts[0] || '';
				var activeModel = activeParts[1] || activeKey;
				// A hand-edited set matches no template, and the host strip paints its
				// active pill outside the group when it is handed an unknown value, so
				// that state gets a tab of its own.
				var modeValue = entryMode === null ? 'custom' : entryMode;
				var modeItems = [
					{ value: 'allday', label: t('help.allday') },
					{ value: 'peak', label: t('help.peak') },
					{ value: 'weekday', label: t('help.weekday') },
				];
				if (modeValue === 'custom') modeItems.push({ value: 'custom', label: t('help.custom') });
				// All-day pricing needs no schedule fields: one rate row, exactly the
				// shape the retired fallback block had.
				var allDayRates = entryMode === 'allday'
					? h(RateFields, {
						values: entry.periods[0],
						className: 'uq-num',
						onChange: function (field, text) {
							var next = {};
							for (var periodField in entry.periods[0]) {
								if (Object.prototype.hasOwnProperty.call(entry.periods[0], periodField)) {
									next[periodField] = entry.periods[0][periodField];
								}
							}
							next[field] = text;
							changePeriod(0, next);
						},
					})
					: null;
				var errorFor = function (index) {
					if (validation.ok !== false || validation.key !== activeKey) return undefined;
					if (validation.index === index) return t(validation.error);
					return undefined;
				};
				editor = h('div', { className: 'uq-card' },
					h('div', { className: 'uq-cardHead' },
						tipped(h('h3', { className: 'uq-cardTitle' }, modelLabelOf(activeProvider, activeModel)), modelHintOf(activeProvider, activeModel)),
						h('span', { className: 'uq-cardAside' }, t('label.currency'))),
					h('div', { className: 'uq-form' },
						h('div', { className: 'uq-field' },
							h('div', { className: 'uq-toolbar' },
								h('div', { className: 'uq-toolbarMain' },
									h(Tabs, {
										id: 'uq-mode',
										label: t('label.priceShape'),
										items: modeItems,
										value: modeValue,
										onChange: function (next) {
											setMode(next);
										},
									})),
								// All-day pricing is a single band: a second window can only
								// overlap it, so the button exists only where there is a
								// period list to extend.
								entryMode === 'allday' ? null : h(Button, {
									className: 'uq-toolbarEnd',
									variant: 'outline',
									size: 'sm',
									icon: iconAt(IconPlus, 12),
									onClick: addPeriod,
								}, t('action.addPeriod'))),
							entry.periods.length === 0
								? h('p', { className: 'uq-hint' }, t('desc.periods'))
								: entryMode === 'allday'
									? allDayRates
									: h(PeriodEditor, {
										periods: entry.periods,
										errorFor: errorFor,
										onChange: changePeriod,
										onRemove: removePeriod,
									})),
						entry.periods.length === 0 || entryMode === 'allday' ? null : h('div', { className: 'uq-field' },
							h('span', { className: 'uq-fieldLabel' }, t('label.preview')),
							h(WeekGrid, { periods: entry.periods })),
						h('div', { className: 'uq-split' },
							h('span', { className: 'uq-hint' }, t('label.estimate') + ': ' + (draftEstimate === null ? '—' : fmtMoney(draftEstimate))),
							h('span', { className: 'uq-hint' }, t('label.savedEstimate') + ': ' + (savedEstimate === null ? '—' : fmtMoney(savedEstimate)))),
						h('div', { className: 'uq-split' },
							h(Button, { variant: 'outline', size: 'sm', onClick: copyToAll }, t('action.applyAll')),
							h(Button, {
								variant: 'ghost',
								size: 'sm',
								icon: iconAt(IconTrash, 12),
								onClick: function () {
									draftActions.removeModel(activeKey);
								},
							}, t('action.clearModel')),
							// No icon: the trash above already means "drop the price", and
							// this one takes the row away too. Only a row that carries a
							// price asks before it goes.
							confirmKey === activeKey
								? h(React.Fragment, null,
									tipped(h(Button, {
										variant: 'outline',
										size: 'sm',
										className: 'uq-danger',
										onClick: confirmRemove,
									}, t('action.delete')), t('tip.removeConfirm')),
									h(Button, {
										variant: 'ghost',
										size: 'sm',
										onClick: function () {
											setConfirmKey(null);
										},
									}, t('action.cancel')))
								: tipped(h(Button, {
									variant: 'ghost',
									size: 'sm',
									className: 'uq-danger',
									onClick: function () {
										requestRemove(activeKey);
									},
								}, t('action.removeModel')), t('tip.removeModel')),
							h('span', { className: 'uq-grow' }),
							h('span', { className: 'uq-hint' }, draftActions.dirty ? t('label.draftDirty') : t('label.draftClean')))));
			}
			return h('div', { className: 'uq-page' },
				h('div', { className: 'uq-wrap' },
					header,
					notice,
					banner,
					settingsCard,
					h('div', { className: 'uq-grid2' }, left, editor)));
		}

		/**
		 * The host's pricing day basis for the price page: the price document
		 * declares no time zone of its own, so the schedule is read against the
		 * host's own clock and the page says which one that is.
		 * @param snapshot - corpus snapshot.
		 * @returns the zone descriptor, or `null`.
		 */
		function priceZone(snapshot) {
			return snapshot === null || snapshot === undefined || snapshot.timezone === undefined ? null : snapshot.timezone;
		}
		//#endregion

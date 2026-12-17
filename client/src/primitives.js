		//#region primitives
		/**
		 * Pick a host primitive, or a local fallback.
		 * @param name - export name.
		 * @param fallback - replacement component.
		 * @returns a renderable component.
		 */
		function primitive(name, fallback) {
			var value = P[name];
			if (typeof value === 'function') return value;
			if (value !== null && typeof value === 'object' && (typeof value.$$typeof === 'symbol' || typeof value.$$typeof === 'number')) return value;
			return fallback;
		}

		/** @param props - children plus optional variant. @returns a plain button. */
		var FallbackButton = React.forwardRef(function FallbackButton(props, ref) {
			var children = props.children;
			var rest = { ref: ref };
			for (var key in props) {
				if (key === 'children' || key === 'variant' || key === 'size' || key === 'icon' || key === 'ref') continue;
				rest[key] = props[key];
			}
			rest.className = 'uq-btn ' + (props.className || '') + (props.variant === 'primary' ? ' uq-btnPrimary' : '');
			rest.type = 'button';
			return h('button', rest, props.icon === undefined ? null : props.icon, children);
		});

		/** @param props - input props. @returns a plain input wrapper. */
		function FallbackInput(props) {
			var rest = {};
			for (var key in props) {
				if (key === 'icon' || key === 'className') continue;
				rest[key] = props[key];
			}
			return h('span', { className: 'uq-input uq-inputFallback ' + (props.className || '') }, h('input', rest));
		}

		/** @param props - children / active / onClick / title. @returns a plain pill. */
		function FallbackPill(props) {
			if (typeof props.onClick === 'function') {
				return h('button', {
					type: 'button',
					className: 'uq-pill ' + (props.className || ''),
					'data-active': props.active === true ? '1' : undefined,
					title: props.title,
					onClick: props.onClick,
				}, props.children);
			}
			return h('span', { className: 'uq-pill ' + (props.className || '') }, props.children);
		}

		/** @param props - children and tone. @returns a plain tag. */
		function FallbackTag(props) {
			return h('span', { className: 'uq-tag ' + (props.className || '') }, props.children);
		}

		/** @param props - `{checked, label, onChange}`. @returns a plain checkbox row. */
		function FallbackCheckbox(props) {
			return h('label', { className: 'uq-check' },
				h('input', {
					type: 'checkbox',
					checked: props.checked === true,
					onChange: function (event) {
						if (typeof props.onChange === 'function') props.onChange(event.target.checked);
					},
				}),
				h('span', null, props.label));
		}

		/**
		 * The one hand-rolled tab strip: used only when the host ships no
		 * `SegmentedTabs`, so the two paths cannot drift.
		 * @param props - `{items, value, onChange, label}`.
		 * @returns the strip element.
		 */
		function TabStripView(props) {
			var items = Array.isArray(props.items) ? props.items : [];
			return h('div', { className: 'uq-tabs', role: 'tablist', 'aria-label': props.label },
				items.map(function (item) {
					return h('button', {
						key: item.value,
						type: 'button',
						role: 'tab',
						className: 'uq-tab',
						'data-active': item.value === props.value ? '1' : undefined,
						'aria-selected': item.value === props.value,
						onClick: function () {
							if (typeof props.onChange === 'function') props.onChange(item.value);
						},
					}, item.label);
				}));
		}

		/** @param props - `{state}`. @returns the plain dot used when the host has no `StateDot`. */
		function FallbackDot(props) {
			return h('span', { className: 'uq-dot', 'data-on': props.state === 'done' ? '1' : '0' });
		}

		/** @param props - `{className, children}`. @returns the children in one plain list box. */
		function PlainRows(props) {
			return h('div', { className: props.className }, props.children);
		}

		/** @param props - `{className, children}`. @returns a plain, unstyled shimmer. */
		function FallbackShimmer(props) {
			return h('span', { className: 'uq-shimmer ' + (props.className || '') }, props.children);
		}

		var Button = primitive('Button', FallbackButton);
		var Input = primitive('Input', FallbackInput);
		var Pill = primitive('Pill', FallbackPill);
		var Tag = primitive('Tag', FallbackTag);
		var Checkbox = primitive('Checkbox', FallbackCheckbox);
		/** Host dropdown; absent in an old build, where the manual form still works. */
		var Menu = primitive('Menu', null);
		/** One on/off switch; degrades to the checkbox row. */
		var Switch = primitive('Switch', FallbackCheckbox);
		/** Self-dismissing notice; absent only in an old build. */
		var Toast = primitive('Toast', null);
		var TextShimmer = primitive('TextShimmer', FallbackShimmer);
		var StateDot = primitive('StateDot', FallbackDot);
		var AnimatedRows = primitive('AnimatedRows', PlainRows);

		/**
		 * Icon components, taken straight off the host module so a mistyped name
		 * fails at load instead of rendering nothing at runtime.
		 */
		var IconGauge = P.IconGaugeOutlineRegular || null;
		var IconChevronLeft = P.IconChevronLeftOutlineRegular || null;
		var IconWarning = P.IconWarningOutlineRegular || null;
		var IconRefresh = P.IconRefreshOutlineRegular || null;
		var IconSettings = P.IconSettingsOutlineRegular || null;
		var IconPlus = P.IconPlusOutlineRegular || null;
		var IconTrash = P.IconTrashOutlineRegular || null;
		var IconCheck = P.IconCheckOutlineRegular || null;

		/**
		 * Render one resolved icon at a pixel size.
		 * @param Component - icon component, or `null`.
		 * @param size - pixel size.
		 * @returns the icon element, or `null`.
		 */
		function iconAt(Component, size) {
			return Component === null ? null : h(Component, { size: size });
		}

		/** Isolates a primitive failure so the surrounding slot entry survives. */
		var Boundary = class extends React.Component {
			/** @param props - children. */
			constructor(props) {
				super(props);
				this.state = { failed: false };
			}

			/**
			 * React error hook.
			 * @returns the next state.
			 */
			static getDerivedStateFromError() {
				return { failed: true };
			}

			/**
			 * Render children or the fallback.
			 * @returns the element tree.
			 */
			render() {
				if (this.state.failed) return this.props.fallback === undefined ? null : this.props.fallback;
				return this.props.children;
			}
		};
		//#endregion


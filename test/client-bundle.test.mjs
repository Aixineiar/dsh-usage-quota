/**
 * The generated browser bundle: it must load, expose the plugin contract, and
 * register its slots against a minimal host.
 *
 * This is the cheapest net that catches a broken build, a chunk that lost its
 * scope, or an inlined shared module that no longer parses — the failure modes
 * a browser would show as "the panel is simply gone".
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const { name: packageName } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

/**
 * Run `client.js` the way the host's module loader does.
 * @returns the plugin definition passed to `window.__ModuleLoader__.load`.
 */
async function loadDefinition() {
	const code = await readFile('client.js', 'utf8');
	let definition = null;
	const sandbox = {
		window: {
			__ModuleLoader__: {
				load(value) {
					definition = value;
				},
			},
		},
		console,
	};
	vm.createContext(sandbox);
	new vm.Script(code, { filename: 'client.js' }).runInContext(sandbox);
	return definition;
}

/** @returns the React surface the bundle touches at load time. */
function reactStub() {
	class Component {
		constructor(props) {
			this.props = props;
			this.state = {};
		}
	}

	return {
		createElement(type, props, ...children) {
			return { type, props: { ...props, children } };
		},
		Fragment: Symbol('Fragment'),
		Component,
		createContext(value) {
			return { Provider: value, Consumer: value };
		},
		forwardRef(render) {
			return render;
		},
		useState(initial) {
			return [typeof initial === 'function' ? initial() : initial, () => {}];
		},
		useReducer(reducer, initial) {
			return [initial, () => {}];
		},
		useMemo(factory) {
			return factory();
		},
		useCallback(fn) {
			return fn;
		},
		useRef(value) {
			return { current: value };
		},
		useEffect() {},
		useLayoutEffect() {},
		useSyncExternalStore(_subscribe, getSnapshot) {
			return getSnapshot();
		},
	};
}

/** @returns a `require` that answers like the host loader. */
function requireStub() {
	return (name) => {
		if (name === 'react') return reactStub();
		if (name === '@deepseek-ai/dsh-client-ui-primitives') return {};
		throw new Error(`not provided in this test: ${name}`);
	};
}

test('the bundle loads and exposes the plugin contract', async () => {
	const definition = await loadDefinition();
	assert.equal(definition.id, packageName);
	assert.equal(typeof definition.factory, 'function');
	const plugin = definition.factory(requireStub());
	// The factory runs in its own VM realm, so its arrays do not share this
	// realm's Array prototype; compare their contents, not their identity.
	assert.equal(plugin.inject.join(','), 'slots,locale');
	assert.equal(typeof plugin.apply, 'function');
});

test('the plugin registers its three surfaces', async () => {
	const definition = await loadDefinition();
	const plugin = definition.factory(requireStub());
	const registered = [];
	const effects = [];
	const ctx = {
		get(name) {
			if (name === 'locale') {
				return { register() {}, bind() { return null; } };
			}
			return undefined;
		},
		effect(execute, label) {
			effects.push(label);
			const dispose = execute();
			return typeof dispose === 'function' ? dispose : () => {};
		},
		slots: {
			inject(name, register) {
				register();
			},
			register(def, component) {
				registered.push({ def, component });
				return () => {};
			},
		},
	};
	plugin.apply(ctx);
	assert.deepEqual(registered.map(entry => entry.def.name), [
		'sidebar.footer.action',
		'conversation.input.dock',
		'main',
		'main',
	]);
	assert.deepEqual(registered.filter(entry => entry.def.name === 'main').map(entry => entry.def.key), [
		'usage-quota',
		'usage-quota-prices',
	]);
	for (const entry of registered) assert.equal(typeof entry.component, 'function');
	assert.deepEqual(effects, ['usage-quota: styles']);
});

test('the bundle carries the inlined shared contracts, not hand copies', async () => {
	const code = await readFile('client.js', 'utf8');
	assert.ok(code.includes('//#region shared (generated from lib/shared.js and lib/schedule.js)'));
	assert.ok(code.includes("PROJECTION_KEY = 'usageQuotaByModel';"));
	assert.ok(code.includes("SNAPSHOT_PATH = '/api/usage-quota/snapshot';"));
	assert.ok(code.includes('function zoneDayKey('), 'the shared calendar rules are inlined');
	assert.ok(!code.includes('function localDayKey('), 'the old browser-local day key is gone');
	assert.ok(code.includes('node scripts/build-client.mjs'), 'the file says how it was produced');
});

test('the locale metadata is generated from the same dictionary as the page', async () => {
	const code = await readFile('client.js', 'utf8');
	const zh = JSON.parse(await readFile('locale/zh.json', 'utf8'));
	const en = JSON.parse(await readFile('locale/en.json', 'utf8'));
	assert.ok(code.includes(`'name': '${zh.meta.title}'`));
	assert.ok(code.includes(`'name': '${en.meta.title}'`));
	assert.ok(code.includes(zh.meta.description));
	assert.ok(code.includes(en.meta.description));
});

test('the shape strip is never handed a value its items do not carry', async () => {
	const code = await readFile('client.js', 'utf8');
	// The host strips slides its active pill to `index * 100%`, so an unknown
	// value is index -1 and paints that pill outside the group — the floating
	// grey box the price page showed after a period was added.
	assert.ok(code.includes('if (known !== true) value ='), 'an unknown tab value is clamped to a real item');
	assert.ok(code.includes("if (modeValue === 'custom') modeItems.push("), 'a hand-written period set has a tab of its own');
	assert.ok(code.includes("'help.custom'"), 'and that tab is labelled in both dictionaries');
});

test('all-day pricing offers no add-period button', async () => {
	const code = await readFile('client.js', 'utf8');
	// One all-day band is the whole schedule: a second window could only
	// overlap it, so the button is not offered there.
	assert.ok(code.includes("entryMode === 'allday' ? null : h(Button, {"), 'the add-period button is hidden for the single all-day band');
	assert.ok(code.includes('.uq-toolbarEnd{margin-left:auto'), 'the trailing action is pinned to the row edge');
});

test('the sidebar row pins its measurement to the right edge', async () => {
	const code = await readFile('client.js', 'utf8');
	// The label does not grow, so without an auto margin the measurement sits
	// right next to it instead of at the row's right edge.
	assert.ok(code.includes('.uq-sideValue{flex:0 0 auto;margin-left:auto'), 'the measurement is pushed to the row edge');
});

test('total mode prices the open session model, not the whole corpus', async () => {
	const code = await readFile('client.js', 'utf8');
	// The row used to read `snapshot.totals.total` — every model of every
	// session — so the figure never moved when the model changed.
	assert.ok(!code.includes('snapshot.totals.total'), 'the corpus-wide total is gone from the sidebar');
	assert.ok(code.includes('derived.models[index].model.key === routeKey'), 'the model row is looked up by route key');
	assert.ok(code.includes("corpus.row === null) text = '—'"), 'no model means a dash, not the corpus total');
});

test('only "done" paints a dot: "ongoing" is the host spinning ring', async () => {
	const code = await readFile('client.js', 'utf8');
	assert.ok(code.includes("props.pricedOf(item.key) ? 'done' : 'warning'"), 'a priced model is settled, not ongoing');
	assert.ok(code.includes("'data-on': props.state === 'done' ? '1' : '0'"), 'the fallback dot follows the same state');
});

test('a zero rate is an empty box with a 0 placeholder', async () => {
	const code = await readFile('client.js', 'utf8');
	assert.ok(code.includes('function rateText('), 'the draft keeps the display text of a rate');
	assert.ok(code.includes('input: rateText(period'), 'a stored zero becomes an empty box');
	assert.ok(code.includes("return number > 0 ? String(number) : '';"), 'zero shows as a placeholder, not as text');
});

test('each table has its own order control: by time or by tokens', async () => {
	const code = await readFile('client.js', 'utf8');
	assert.ok(code.includes("id: 'uq-order-model'") && code.includes("id: 'uq-order-session'"), 'each card draws its own control');
	assert.ok(code.includes("'order.time'") && code.includes("'order.tokens'"), 'both options are labelled');
	assert.ok(code.includes('function sortRowsOf('), 'one ordering helper serves both tables');
	assert.ok(code.includes('sort: modelSort') && code.includes('sort: sessionSort'), 'each table reads only its own order');
	assert.ok(!code.includes('sortArg'), 'no shared order is left over');
	assert.ok(code.includes('row.model.lastAt === undefined ? null : row.model.lastAt'), 'models order by last use');
	assert.ok(code.includes('row.session.updatedAt === undefined ? null : row.session.updatedAt'), 'sessions order by their own clock');
	assert.ok(code.includes('.uq-page [role="tab"][aria-selected="true"]{font-weight:400}'), 'the selected tab keeps its width');
	assert.ok(!code.includes("'uq-tHeadCell'"), 'no clickable header cells remain');
});

test('every remembered choice reads storage on mount and saves on change', async () => {
	const code = await readFile('client.js', 'utf8');
	for (const key of [
		'dsh-usage-quota:modelOrder:v1',
		'dsh-usage-quota:sessionOrder:v1',
		'dsh-usage-quota:pageSize:v1',
		'dsh-usage-quota:pricesModel:v1',
	]) {
		assert.ok(code.includes(`'${key}'`), `${key} is declared`);
	}
	// A choice that is written but never read (or read but never written) is the
	// bug this guards: the value resets every time the page is re-entered.
	assert.ok(code.includes('React.useState(modelOrderStored())'), 'the model order starts from storage');
	assert.ok(code.includes('React.useState(sessionOrderStored())'), 'the session order starts from storage');
	assert.ok(code.includes('React.useState(pageSizeStored())'), 'the page size starts from storage');
	assert.ok(code.includes("React.useState(storedModel === '' ? null : storedModel)"), 'the price page reopens the last model');
	assert.ok(code.includes('modelOrderSave(mode)') && code.includes('sessionOrderSave(mode)'), 'both order changes are saved');
	assert.ok(code.includes('pageSizeSave(next)'), 'the page size change is saved');
	assert.ok(code.includes('pricesModelSave(key)'), 'the model chosen on the price page is saved');
	assert.ok(code.includes('function pricesModelStored()'), 'and read back on the next visit');
});

test('a brand new session still names its model', async () => {
	const code = await readFile('client.js', 'utf8');
	// The durable projection stays empty until the session records a
	// `model/selection` or a `request/header`, which a brand new session never
	// has — so the row showed a dash while the composer plainly named a model.
	// The model seat's directory answers instead: its `current` is exactly
	// `recorded selection ?? deployment default`.
	assert.ok(code.includes("ctx.get('modelDirectories')"), 'the model seat is the fallback source');
	assert.ok(code.includes('directoryFor(sessionId)'), 'and it is the open session\'s own directory');
	assert.ok(code.includes('props.routeSourceOf(sessionId)'), 'the tracker asks for it once per session');
	assert.ok(
		code.includes('var route = projected === null || projected === undefined ? seatRoute : projected;'),
		'a recorded route still wins over the default',
	);
	assert.ok(
		code.includes('return state === null || state === undefined ? null : state.current;'),
		'the seat read tolerates a store without a value',
	);
	assert.ok(!code.includes('agentDefaultModel'), 'no second rule for the default model is invented');
	// The three names the tracker calls must be the three the source returns; a
	// silent rename would leave the fallback wired to nothing.
	assert.ok(code.includes('return source.subscribe(listener);'), 'subscribe is forwarded');
	assert.ok(code.includes('return source.snapshot();'), 'the snapshot is read through it');
	assert.ok(code.includes('if (source !== null) source.load();'), 'and the catalog is loaded through it');
});

test('the fallback source resolves the open session\'s model directory', async () => {
	const definition = await loadDefinition();
	const plugin = definition.factory(requireStub());
	const loads = [];
	const store = {
		state: { current: null },
		subscribed: 0,
		subscribe() {
			this.subscribed += 1;
			return () => {};
		},
		getSnapshot() {
			return this.state;
		},
	};
	const asked = [];
	const ctx = {
		get(name) {
			if (name === 'locale') return { register() {}, bind() { return null; } };
			if (name === 'modelDirectories') {
				return {
					directoryFor(sessionId) {
						asked.push(sessionId);
						return { store, load() { loads.push(sessionId); return Promise.resolve(); } };
					},
				};
			}
			return undefined;
		},
		effect() { return () => {}; },
		slots: { inject(_name, register) { register(); }, register() { return () => {}; } },
	};
	const registered = [];
	ctx.slots.register = (def, component) => {
		registered.push({ def, component });
		return () => {};
	};
	plugin.apply(ctx);
	const dock = registered.find(entry => entry.def.name === 'conversation.input.dock');
	const element = dock.component({ sessionId: 'session-x', useProjection: () => undefined });
	// `Boundary` wraps the tracker; the tracker element carries the injected props.
	const tracker = element.props.children[0];
	const source = tracker.props.routeSourceOf;
	assert.equal(source(null), null, 'no session, no source');
	assert.equal(source(''), null, 'an empty id is not a session');
	const resolved = source('session-x');
	assert.deepEqual(asked, ['session-x'], 'it asks for that session\'s directory');
	assert.equal(resolved.snapshot(), null, 'an unresolved directory reads as no model');
	store.state = { current: { provider: 'agent2api', model: 'deepseek-v4.1-flash' } };
	assert.deepEqual(resolved.snapshot(), { provider: 'agent2api', model: 'deepseek-v4.1-flash' }, 'the seat\'s current model is what it publishes');
	resolved.subscribe(() => {});
	assert.equal(store.subscribed, 1, 'the store is subscribed through the source');
	resolved.load();
	assert.deepEqual(loads, ['session-x'], 'loading the catalog is shared with the seat');
});

test('the fallback source is optional: no model-selection plugin still renders', async () => {
	const code = await readFile('client.js', 'utf8');
	assert.ok(code.includes("typeof directories.directoryFor !== 'function'"), 'a missing service answers null');
	assert.ok(code.includes('if (source === null) return function () { return null; };'), 'the snapshot hook stays null without it');
	assert.ok(code.includes('if (source !== null) source.load();'), 'the catalog is loaded once per session');
});

test('a model is shown by its display name, with the route as the hint', async () => {
	const code = await readFile('client.js', 'utf8');
	// The host already names its models (`OpenAI: GPT-6 Luna` for the route
	// `openrouter-proxy/openai/gpt-6`); printing the route made every surface read
	// like a log line. Prices and usage stay keyed by route — only the text moves.
	assert.ok(code.includes('function modelLabels('), 'one index maps a route to its display name');
	assert.ok(code.includes('if (models === null || labelMemo.source === models) return labelMemo.index;'), 'and is rebuilt only when the catalog changes');
	assert.ok(code.includes('function modelLabelOf('), 'the visible name');
	assert.ok(code.includes('function modelHintOf('), 'the hover hint');
	assert.ok(code.includes("return typeof label === 'string' && label !== '' ? label : id;"), 'a route the catalog does not know keeps its id');
	assert.ok(code.includes("return label + ' \\u00b7 ' + owner + id;"), 'the hint carries the route when the two differ');

	for (const site of [
		'label: modelLabelOf(row.model.provider, row.model.model)',
		'var label = modelLabelOf(row.model.provider, row.model.model);',
		'var modelLabel = modelLabelOf(model.provider, model.model);',
		'var label = modelLabelOf(item.provider, item.model);',
	]) {
		assert.ok(code.includes(site), `${site} shows the display name`);
	}
	assert.ok(!code.includes('label: row.model.model'), 'no series or segment is labelled by the route');
	assert.ok(code.includes("modelLabelOf(activeProvider, activeModel)"), 'the price editor is titled by display name');
	assert.ok(code.includes("label: modelLabel + ' — ' + providerLabel"), 'the picker names models the way the composer does');
	assert.ok(!code.includes("modelLabel + ' \\u00b7 ' + item.model"), 'and no longer appends the route');
	assert.ok(code.includes('var modelHint = value.hasModel ? modelHintOf(value.provider, value.model) : \'\';'), 'the sidebar hint follows the same rule');
});

test('deleting a model asks only when a price would go with it', async () => {
	const code = await readFile('client.js', 'utf8');
	// Clearing the price leaves the row behind; deleting it drops the draft entry
	// and keeps the row out of this visit's list. A row that still carries a price
	// asks first — an empty row goes at once, with nothing to confirm.
	assert.ok(code.includes('var wouldDropPrice = function (key)'), 'one predicate decides');
	assert.ok(code.includes('return saved !== undefined && saved !== null && hasPrice(saved) === true;'), 'a saved price counts as well as a drafted one');
	assert.ok(code.includes('if (!wouldDropPrice(key)) {') && code.includes('setConfirmKey(key);'), 'no price deletes at once, a price asks');
	assert.ok(code.includes('var confirmRemove = function ()'), 'and the confirmation deletes');
	assert.ok(code.includes("t('action.delete')") && code.includes("t('action.cancel')"), 'the prompt offers delete and cancel');
	assert.ok(code.includes('return hidden.indexOf(item.key) === -1;'), 'the list leaves deleted rows out');
	assert.ok(code.includes('markHidden(id, false);') && code.includes('markHidden(key, false);'), 'picking a route again brings it back');
	assert.ok(!code.includes('hiddenModels'), 'nothing about the deletion is remembered: the draft is');
	assert.ok(code.includes('.uq-page .uq-danger{color:var(--dsw-alias-state-error-primary)}'), 'the destructive action is marked as one');
});

test('every surface redraws when the catalog answers', async () => {
	const code = await readFile('client.js', 'utf8');
	const subscriptions = code.split('useModelCatalog();').length - 1;
	assert.ok(subscriptions >= 2, 'the usage page and the sidebar subscribe');
	const reads = code.split('void loadModels(false);').length - 1;
	assert.ok(reads >= 2, 'the catalog is read at start, not only when the price page opens');
});

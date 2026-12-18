/**
 * Generated-bundle smoke tests.
 *
 * Core pricing/derivation/store behaviour lives in executable tests:
 * `test/pricing.test.mjs`, `test/client-behavior.test.mjs`,
 * `test/pricing-perf.test.mjs` and `test/perf-client.test.mjs`. This file only
 * checks the artifact contract that cannot be exercised by importing modules:
 * the single-file bundle loads through the host loader, registers its slots,
 * keeps the shared host modules inlined and stays in sync with its sources.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { TEXT } from '../client/src/text.js';

const ROOT = new URL('..', import.meta.url);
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

test('the locale metadata files come from the same dictionary as the page', async () => {
	const zh = JSON.parse(await readFile('locale/zh.json', 'utf8'));
	const en = JSON.parse(await readFile('locale/en.json', 'utf8'));
	for (const [language, file] of [['zh', zh], ['en', en]]) {
		assert.equal(file.meta.title, TEXT[language]['name']);
		assert.equal(file.meta.description, TEXT[language]['description']);
		assert.equal(file.meta.detail, 'docs/DETAIL.md');
		assert.deepEqual(Object.keys(file.meta).sort(), ['description', 'detail', 'title']);
	}
	assert.notEqual(zh.meta.title, en.meta.title);
	assert.notEqual(zh.meta.description, en.meta.description);
});

test('generated client.js and locale files are in sync with their sources', () => {
	// Runs the build's --check mode without writing: a stale bundle or a
	// missing dictionary key fails here just as `npm run build:check` would.
	const output = execFileSync(process.execPath, ['scripts/build-client.mjs', '--check'], {
		cwd: ROOT,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	assert.match(output, /up to date/);
});

test('the bundle carries the inlined shared host modules, not hand copies', async () => {
	const code = await readFile('client.js', 'utf8');
	assert.ok(code.includes('//#region shared (generated from lib/shared.js and lib/schedule.js)'));
	assert.ok(code.includes("PROJECTION_KEY = 'usageQuotaByModel';"));
	assert.ok(code.includes("SNAPSHOT_PATH = '/api/usage-quota/snapshot';"));
	assert.ok(code.includes('function zoneDayKey('));
	assert.ok(!code.includes('function localDayKey('), 'the old browser-local day key is gone');
	assert.ok(code.includes('node scripts/build-client.mjs'), 'the file says how it was produced');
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

test('the fallback source is optional: a host without modelDirectories still applies cleanly', async () => {
	const definition = await loadDefinition();
	const plugin = definition.factory(requireStub());
	let registered = 0;
	const ctx = {
		get(name) {
			if (name === 'locale') return { register() {}, bind() { return null; } };
			return undefined;
		},
		effect() { return () => {}; },
		slots: {
			inject(_name, register) { register(); },
			register() {
				registered += 1;
				return () => {};
			},
		},
	};
	assert.doesNotThrow(() => plugin.apply(ctx));
	assert.ok(registered >= 4, 'all surfaces registered even without a model-directory service');
});

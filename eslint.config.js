/**
 * Minimal static checking: the three rules the review asked for, on the files a
 * human writes. `client.js` is generated and excluded; the browser chunks are
 * concatenated into one function scope, so `no-undef` cannot see across them and
 * is off there.
 *
 * Run with `npx eslint .` (ESLint is not installed by default: this plugin ships
 * no dependencies, so adding a devDependency is a developer's choice).
 *
 * @module dsh-usage-quota/eslint.config
 */

/** Globals of the Node half, the build script and the tests. */
const NODE_GLOBALS = {
	AbortSignal: 'readonly',
	Buffer: 'readonly',
	Intl: 'readonly',
	URL: 'readonly',
	clearInterval: 'readonly',
	clearTimeout: 'readonly',
	console: 'readonly',
	fetch: 'readonly',
	process: 'readonly',
	setInterval: 'readonly',
	setTimeout: 'readonly',
	structuredClone: 'readonly',
};

/** Globals the browser half touches. */
const BROWSER_GLOBALS = {
	AbortSignal: 'readonly',
	Intl: 'readonly',
	URL: 'readonly',
	clearInterval: 'readonly',
	clearTimeout: 'readonly',
	console: 'readonly',
	document: 'readonly',
	fetch: 'readonly',
	localStorage: 'readonly',
	navigator: 'readonly',
	setInterval: 'readonly',
	setTimeout: 'readonly',
	window: 'readonly',
};

/** Rules that apply everywhere. */
const BASE_RULES = {
	'no-unreachable': 'error',
	'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
	'no-useless-escape': 'warn',
};

export default [
	{ ignores: ['client.js', 'node_modules/**', 'tmp/**', '.code-review/**'] },
	{
		files: ['**/*.js', '**/*.mjs'],
		languageOptions: {
			ecmaVersion: 2024,
			sourceType: 'module',
			globals: NODE_GLOBALS,
		},
		rules: {
			...BASE_RULES,
			'no-undef': 'error',
		},
	},
	{
		// The browser chunks share one function scope once bundled; ESLint sees
		// them one file at a time, so cross-chunk names would read as undefined.
		files: ['client/src/**/*.js'],
		languageOptions: {
			ecmaVersion: 2024,
			sourceType: 'script',
			globals: BROWSER_GLOBALS,
		},
		rules: {
			...BASE_RULES,
			'no-undef': 'off',
		},
	},
];

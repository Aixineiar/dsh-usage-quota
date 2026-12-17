/**
 * Build `client.js`, `locale/zh.json` and `locale/en.json`.
 *
 * A DSH client plugin is one file loaded through `window.__ModuleLoader__`, and
 * it cannot `import` anything from the host half. Two consequences shape this
 * script:
 *
 *   1. the browser half is written as plain chunks under `client/src/` and
 *      concatenated into the single bundle, in the order listed below —
 *      the chunks share one function scope, exactly like the monolith they
 *      replace, so `var` hoisting and the `//#region` markers still work;
 *   2. the two modules both halves must share (`lib/shared.js` constants and
 *      `lib/schedule.js` calendar/pricing rules) are INLINED here by stripping
 *      their `export` keywords, which is why those files may hold nothing but
 *      plain declarations.
 *
 * The localized plugin metadata (`locale/*.json`) is generated from
 * `client/src/text.js` so the plugin list and the page cannot drift apart.
 *
 * Usage: `node scripts/build-client.mjs [--check]`
 *   --check  fail when the checked-in `client.js` / locale files are stale.
 *
 * @module dsh-usage-quota/scripts/build-client
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Chunks of the bundle body, in evaluation order. */
const CHUNKS = [
	'text',
	'constants',
	'format',
	'pricing',
	'stores',
	'primitives',
	'styles',
	'components',
	'sidebar',
	'usage-page',
	'prices-page',
	'apply',
];

/** Host modules inlined into the bundle, in the order the chunks need them. */
const INLINED = ['lib/shared.js', 'lib/schedule.js'];

/** Chunks that carry no `export`; kept as a guard against editing generated files. */
const SOURCE_MARK = '//#region';

/**
 * Read one source file, failing loudly on a missing chunk.
 * @param path - repository-relative path.
 * @returns the file text.
 */
async function readSource(path) {
	try {
		return await readFile(join(ROOT, path), 'utf8');
	} catch (error) {
		throw new Error(`build-client: cannot read ${path}: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/**
 * Turn one ESM module into a bundle chunk: drop the import lines and the
 * `export` keyword, keep everything else verbatim.
 * @param path - repository-relative path of the module.
 * @param text - its source.
 * @returns the inlinable text.
 */
function inlineModule(path, text) {
	const kept = [];
	for (const line of text.split('\n')) {
		if (/^import\s/.test(line) || /^} from '/.test(line)) {
			throw new Error(`build-client: ${path} must not import anything (found ${JSON.stringify(line)})`);
		}
		if (/^export\s*\{/.test(line) || /^export default\b/.test(line)) {
			throw new Error(`build-client: ${path} must not use ${line.trim()}`);
		}
		kept.push(line.replace(/^export\s+/, ''));
	}
	const body = kept.join('\n').trimEnd();
	if (/^export\b/m.test(body)) throw new Error(`build-client: ${path} still contains "export" after inlining`);
	if (/^import\b/m.test(body)) throw new Error(`build-client: ${path} still contains "import" after inlining`);
	return `${body}\n`;
}

/**
 * Assemble the bundle text.
 * @returns the generated `client.js` contents.
 */
async function buildBundle() {
	const parts = [await readSource('client/src/_prelude.js')];
	for (const name of CHUNKS) {
		if (name === 'constants') {
			parts.push('\t\t//#region shared (generated from lib/shared.js and lib/schedule.js)\n');
			for (const path of INLINED) parts.push(inlineModule(path, await readSource(path)));
			parts.push('\t\t//#endregion\n\n');
		}
		const chunk = await readSource(`client/src/${name}.js`);
		if (!chunk.includes(SOURCE_MARK)) throw new Error(`build-client: client/src/${name}.js lost its region marker`);
		parts.push(chunk);
	}
	parts.push(await readSource('client/src/_footer.js'));
	return parts.join('');
}

/**
 * Evaluate the text chunk to read its dictionary — the chunk is a plain object
 * literal, so this needs no bundler.
 * @returns the `TEXT` dictionary.
 */
async function readDictionary() {
	const source = await readSource('client/src/text.js');
	const factory = new Function(`${source}\nreturn TEXT;`);
	return factory();
}

/**
 * Render one locale file from the dictionary.
 * @param dictionary - the `TEXT` object.
 * @param language - `zh` or `en`.
 * @returns the JSON text.
 */
function localeFile(dictionary, language) {
	const words = dictionary[language] ?? {};
	const meta = {
		title: typeof words.name === 'string' ? words.name : '',
		description: typeof words.description === 'string' ? words.description : '',
		// The plugin detail page renders this file; the plugin manager resolves it
		// relative to the package root.
		detail: 'docs/DETAIL.md',
	};
	return `${JSON.stringify({ meta }, null, 2)}\n`;
}

const check = process.argv.includes('--check');
const bundle = await buildBundle();
const dictionary = await readDictionary();
const outputs = new Map([
	['client.js', bundle],
	['locale/zh.json', localeFile(dictionary, 'zh')],
	['locale/en.json', localeFile(dictionary, 'en')],
]);

let stale = 0;
for (const [path, text] of outputs) {
	const current = await readFile(join(ROOT, path), 'utf8').catch(() => null);
	if (current === text) continue;
	stale += 1;
	if (check) {
		console.error(`build-client: ${path} is stale — run node scripts/build-client.mjs`);
		continue;
	}
	await writeFile(join(ROOT, path), text, 'utf8');
	console.log(`build-client: wrote ${path} (${text.length} bytes)`);
}
if (stale === 0) console.log('build-client: up to date');
if (check && stale > 0) process.exitCode = 1;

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
 *   2. the modules both halves must share (`lib/shared.js` constants and
 *      `lib/schedule.js` calendar/pricing rules) are INLINED here by stripping
 *      their `export` keywords, which is why those files may hold nothing but
 *      plain declarations.
 *
 * Testable client chunks (`text`, `constants`, `format`, `pricing-core`,
 * `pricing`, `usage-core`, `stores`) are written as real ES modules so
 * `node --test` can import them directly. The bundler removes their `import`
 * lines and `export` keywords; the declarations then live in the same single
 * function scope, which is what lets the remaining page chunks call them.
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
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Chunks of the bundle body, in evaluation order. */
const CHUNKS = [
	'text',
	'constants',
	'format',
	'pricing-core',
	'pricing',
	'usage-core',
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

/** Module specifiers a client chunk may import; all are inlined into the bundle. */
const BUNDLED_MODULES = new Set([
	'./constants.js',
	'./text.js',
	'./format.js',
	'./pricing-core.js',
	'./pricing.js',
	'./usage-core.js',
	'./stores.js',
	'../../lib/shared.js',
	'../../lib/schedule.js',
]);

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
 * Extract and validate the module specifier of one import statement.
 * @param path - repository-relative path of the chunk.
 * @param statement - the complete import statement.
 * @returns the specifier.
 */
function importSpecifierOf(path, statement) {
	const match = /from\s+'([^']+)'\s*;?\s*$/.exec(statement.trim());
	if (match === null) throw new Error(`build-client: ${path} has an unsupported import: ${statement.trim()}`);
	if (!BUNDLED_MODULES.has(match[1])) {
		throw new Error(`build-client: ${path} imports ${match[1]} which is not bundled into client.js`);
	}
	return match[1];
}

/**
 * Turn one client chunk into inlinable text. Chunks written as ES modules may
 * carry single- or multi-line `import ... from '...';` statements and one-line
 * `export { ... };` lists; those are stripped after validation. Remaining
 * `export` keywords on declarations are stripped too. Plain chunks pass through.
 * @param path - repository-relative path of the chunk.
 * @param text - its source.
 * @returns the inlinable text.
 */
function bundleChunk(path, text) {
	const kept = [];
	const lines = text.split('\n');
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const trimmed = line.trim();
		if (/^import\s/.test(trimmed)) {
			let statement = line;
			while (!/from\s+'[^']+'\s*;?\s*$/.test(statement.trim()) && index + 1 < lines.length) {
				index += 1;
				statement += '\n' + lines[index];
			}
			importSpecifierOf(path, statement);
			continue;
		}
		if (/^export\s*\{/.test(trimmed)) {
			let closed = /\}\s*;?\s*$/.test(trimmed);
			while (!closed && index + 1 < lines.length) {
				index += 1;
				closed = /\}\s*;?\s*$/.test(lines[index].trim());
			}
			if (!closed) throw new Error(`build-client: ${path} has an unterminated export list`);
			continue;
		}
		kept.push(line.replace(/^(\s*)export\s+/, '$1'));
	}
	const body = kept.join('\n').trimEnd();
	if (/^\s*export\b/m.test(body)) throw new Error(`build-client: ${path} still contains "export" after bundling`);
	if (/^\s*import\b/m.test(body)) throw new Error(`build-client: ${path} still contains "import" after bundling`);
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
		parts.push(bundleChunk(`client/src/${name}.js`, chunk));
	}
	parts.push(await readSource('client/src/_footer.js'));
	return parts.join('');
}

/**
 * Read the dictionary by importing the real `text.js` module, so the bundle
 * and the tests share one source of strings.
 * @returns the `TEXT` dictionary.
 */
async function readDictionary() {
	const module = await import(pathToFileURL(join(ROOT, 'client/src/text.js')).href);
	if (module.TEXT === null || typeof module.TEXT !== 'object') {
		throw new Error('build-client: client/src/text.js must export TEXT');
	}
	return module.TEXT;
}

/**
 * Both languages must carry the same keys and string values; a missing
 * translation would silently fall back to Chinese on an English host.
 * @param dictionary - the `TEXT` object.
 */
function assertDictionary(dictionary) {
	const languages = ['zh', 'en'];
	const keySets = {};
	for (const language of languages) {
		const words = dictionary[language];
		if (words === null || typeof words !== 'object') throw new Error(`build-client: TEXT.${language} is missing`);
		for (const [key, value] of Object.entries(words)) {
			if (typeof value !== 'string') throw new Error(`build-client: TEXT.${language}[${JSON.stringify(key)}] must be a string`);
		}
		keySets[language] = Object.keys(words).sort();
	}
	const missingInEn = keySets.zh.filter(key => !Object.prototype.hasOwnProperty.call(dictionary.en, key));
	const missingInZh = keySets.en.filter(key => !Object.prototype.hasOwnProperty.call(dictionary.zh, key));
	if (missingInEn.length > 0 || missingInZh.length > 0) {
		throw new Error(`build-client: locale keys differ — missing in en: [${missingInEn.join(', ')}]; missing in zh: [${missingInZh.join(', ')}]`);
	}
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
assertDictionary(dictionary);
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

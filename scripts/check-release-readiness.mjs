/**
 * Local release-readiness gate for the `2.0.0` candidate. 2.0.0 is a local,
 * unpublished DSH 0.4.0-alpha.1 compatibility release; 1.1.3 remains the latest
 * version published on both GitHub Release and npm, and npm 1.1.2 is
 * deprecated. The README / CHANGELOG checks keep both states truthful and
 * record that the npm 1.1.3 tarball's embedded docs are an immutable
 * pre-publish snapshot.
 *
 * Everything here is read-only and local: it reads repository files plus the
 * JSON printed by `npm pack --dry-run --json --ignore-scripts --offline`, and
 * never publishes, pushes, tags, rewrites files, reads `.env*` or uses the
 * network. The pack listing is what npm would actually ship, so it is the
 * authority for "no extra files" and "no private data in the package".
 *
 * Usage:
 *   node scripts/check-release-readiness.mjs            # human summary
 *   node scripts/check-release-readiness.mjs --json     # machine summary
 *   node scripts/check-release-readiness.mjs --no-pack  # static checks only
 *
 * @module dsh-usage-quota/scripts/check-release-readiness
 */

import { execFile } from 'node:child_process';
import { access, readFile, readdir } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The one package name every registration and document must use. */
export const PACKAGE_NAME = '@aixineiar/dsh-usage-quota';

/** The version being prepared locally; it is not published yet. */
export const RELEASE_VERSION = '2.0.0';

/** The DSH range the candidate declares in `engines.dsh`. */
export const ENGINES_DSH = '^0.4.0-alpha.1';

/** Exact ESLint version pinned in devDependencies and the lockfile. */
export const ESLINT_VERSION = '10.17.0';

/** Node major used by CI (see README "开发" for the rationale). */
export const CI_NODE_MAJOR = 24;

/** Short marker README, CHANGELOG and DETAIL carry while 2.0.0 is unpublished. */
export const CANDIDATE_MARKER = '2.0.0 是本地待发布候选';

/** The sentence README and CHANGELOG must carry while 2.0.0 is unpublished. */
export const CANDIDATE_NOTICE = `${CANDIDATE_MARKER}：未提交、未打 tag、未创建 GitHub Release，也未执行 npm publish`;

/** Short marker README, CHANGELOG and DETAIL carry after both channels publish 2.0.0. */
export const PUBLISHED_NOTICE = '2.0.0 已通过 GitHub Release 与 npm 双渠道发布';

/** GitHub Release coordinates for the 2.0.0 candidate once it is published. */
export const RELEASE_TAG = `v${RELEASE_VERSION}`;
export const RELEASE_TAG_URL = `https://github.com/Aixineiar/dsh-usage-quota/releases/tag/${RELEASE_TAG}`;
export const RELEASE_ASSET = `aixineiar-dsh-usage-quota-${RELEASE_VERSION}.tgz`;
export const RELEASE_SPEC = `${PACKAGE_NAME}@${RELEASE_VERSION}`;

/** The latest release actually published on both GitHub Release and npm. */
export const LAST_PUBLISHED_VERSION = '1.1.3';
export const LAST_PUBLISHED_SPEC = `${PACKAGE_NAME}@${LAST_PUBLISHED_VERSION}`;
export const LAST_PUBLISHED_TAG = `v${LAST_PUBLISHED_VERSION}`;
export const LAST_PUBLISHED_TAG_URL = `https://github.com/Aixineiar/dsh-usage-quota/releases/tag/${LAST_PUBLISHED_TAG}`;
export const LAST_PUBLISHED_ASSET = `aixineiar-dsh-usage-quota-${LAST_PUBLISHED_VERSION}.tgz`;
export const LAST_PUBLISHED_TGZ_BYTES = 362037;
export const LAST_PUBLISHED_TGZ_SHA256 = '35a241cfe28a90ed5a7ae368ffcd203bf41e0eacac074341dd1366368fef09ec';
export const LAST_PUBLISHED_NPM_INTEGRITY = 'sha512-fMU+rSGEIAAlGPqYfTUlBoctvQf05u8hP6KS5aAmJnnrFnFfLjxhEcp7Gnu8XapTVB+ZEdSrPucXIpjak1wbFw==';

/** The npm deprecate message placed on 1.1.2 when 1.1.3 was published. */
export const DEPRECATION_MESSAGE = '旧版存在快照历史裁剪与客户端 ID 不匹配问题，请升级到 1.1.3';

/** The release-status sentence the README must keep for the last published release. */
export const LAST_PUBLISHED_NOTICE = 'GitHub Release v1.1.3 与 npm 1.1.3 均已发布；npm 1.1.2 已弃用（deprecated）';

/**
 * Decide which complete documentation state the three public documents carry.
 *
 * Candidate and published are the only accepted states. Every one of README,
 * CHANGELOG and DETAIL must carry the same state's marker, and none of them may
 * carry the other state's marker. Anything else — a half-updated tree, a
 * missing marker, or both markers in one file — is `inconsistent`.
 *
 * @param readme - README.md text (or null when unreadable).
 * @param changelog - CHANGELOG.md text (or null when unreadable).
 * @param detail - docs/DETAIL.md text (or null when unreadable).
 * @returns `'candidate'`, `'published'`, or `'inconsistent'`.
 */
export function detectReleaseState(readme, changelog, detail) {
	const texts = [readme, changelog, detail];
	const candidate = texts.map(text => typeof text === 'string' && text.includes(CANDIDATE_MARKER));
	const published = texts.map(text => typeof text === 'string' && text.includes(PUBLISHED_NOTICE));
	if (candidate.every(Boolean) && !published.some(Boolean)) return 'candidate';
	if (published.every(Boolean) && !candidate.some(Boolean)) return 'published';
	return 'inconsistent';
}

/** Manifest `exports` map that the DSH loader contract relies on. */
export const EXPECTED_EXPORTS = Object.freeze({
	'.': './index.js',
	'./client': './client.js',
	'./locale/*.json': './locale/*.json',
	'./icon': './icon.svg',
});

/** Runtime payload the `files` allowlist must publish. */
export const REQUIRED_FILES_FIELD = Object.freeze([
	'index.js',
	'lib/*.js',
	'client.js',
	'cordis.patch.yml',
	'locale/*.json',
	'docs/*.md',
	'icon.svg',
	'assets/screenshots',
	'README.md',
	'CHANGELOG.md',
	'LICENSE',
]);

/** Scripts that wire build freshness, lint and the release gate into npm/CI. */
export const EXPECTED_SCRIPTS = Object.freeze({
	build: 'node scripts/build-client.mjs',
	'build:check': 'node scripts/build-client.mjs --check',
	test: 'node scripts/build-client.mjs --check && node --test',
	lint: 'eslint .',
	'check:release': 'node scripts/check-release-readiness.mjs',
	prepublishOnly: 'npm run check:release && npm run lint && npm test',
});

/** Every path pattern npm may ship; anything else is an "extra file". */
export const PACK_ALLOWED = Object.freeze([
	/^package\.json$/,
	/^README\.md$/,
	/^CHANGELOG\.md$/,
	/^LICENSE$/,
	/^index\.js$/,
	/^client\.js$/,
	/^cordis\.patch\.yml$/,
	/^icon\.svg$/,
	/^lib\/[A-Za-z0-9._-]+\.js$/,
	/^locale\/[A-Za-z0-9._-]+\.json$/,
	/^docs\/[A-Za-z0-9._-]+\.md$/,
	/^assets\/screenshots\/[A-Za-z0-9._-]+\.png$/,
]);

/** Lifecycle commands that would turn a local check into an external release action. */
const FORBIDDEN_WORKFLOW_ACTIONS = Object.freeze([
	/npm publish/i,
	/npm deprecate/i,
	/gh release/i,
	/git push/i,
]);

/** Text files inside the package that are scanned for accidental private data. */
const TEXT_EXTENSIONS = Object.freeze(['.js', '.cjs', '.mjs', '.json', '.md', '.yml', '.yaml', '.svg', '.txt']);

/** High-signal credential and local-user-path patterns; none may appear in shipped text. */
const PRIVATE_PATTERNS = Object.freeze([
	{ id: 'private-key-block', pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
	{ id: 'aws-access-key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
	{ id: 'github-token', pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
	{ id: 'npm-token', pattern: /\bnpm_[A-Za-z0-9]{20,}\b/ },
	{ id: 'sk-api-key', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
	{ id: 'slack-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
	{ id: 'bearer-token', pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}\b/ },
	{ id: 'windows-user-path', pattern: /[A-Za-z]:\\Users\\[^\\\s"'`]+/i },
	{ id: 'unix-user-home', pattern: /(?:^|[\s"'`(])\/(?:Users|home)\/[A-Za-z0-9._-]+\// },
]);

/**
 * Read a UTF-8 file, treating absence as `null`.
 * @param path - absolute path.
 * @returns file text or `null`.
 */
async function readText(path) {
	try {
		return await readFile(path, 'utf8');
	} catch (error) {
		if (error?.code === 'ENOENT') return null;
		throw error;
	}
}

/**
 * Whether a path exists.
 * @param path - absolute path.
 * @returns `true` when the path can be accessed.
 */
async function exists(path) {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
}

/**
 * Parse JSON, returning `null` instead of throwing.
 * @param text - JSON text or `null`.
 * @returns the parsed value or `null`.
 */
function parseJsonOrNull(text) {
	if (typeof text !== 'string') return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

/**
 * Find the credential and local-user-path patterns in one text.
 * @param text - file contents.
 * @returns pattern ids that matched.
 */
export function findPrivateData(text) {
	return PRIVATE_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ id }) => id);
}

/**
 * Extract inline Markdown link targets.
 * @param markdown - Markdown text.
 * @returns raw targets, in order.
 */
export function markdownLinks(markdown) {
	const targets = [];
	const pattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
	for (const match of markdown.matchAll(pattern)) targets.push(match[1]);
	return targets;
}

/**
 * Audit the pack listing against the allowlist and the runtime files on disk.
 * @param entry - one object from `npm pack --dry-run --json`.
 * @param requiredFiles - repository-relative files that must be packed.
 * @returns `{ files, missing, unexpected }`.
 */
export function auditPackEntries(entry, requiredFiles) {
	const files = Array.isArray(entry?.files)
		? entry.files.map(file => (typeof file === 'string' ? file : file?.path)).filter(path => typeof path === 'string')
		: [];
	const present = new Set(files);
	const missing = requiredFiles.filter(path => !present.has(path));
	const unexpected = files.filter(path => !PACK_ALLOWED.some(pattern => pattern.test(path)));
	return { files, missing, unexpected };
}

/**
 * Parse the JSON `npm pack --json` prints, tolerating npm notices around it.
 * @param stdout - captured stdout.
 * @returns parsed value.
 */
export function parsePackJson(stdout) {
	const text = String(stdout ?? '').trim();
	try {
		return JSON.parse(text);
	} catch {
		const start = text.indexOf('[');
		const end = text.lastIndexOf(']');
		if (start !== -1 && end > start) return JSON.parse(text.slice(start, end + 1));
		throw new Error('npm pack --json did not print a JSON array');
	}
}

/**
 * Run the local dry-run pack command and return its file listing.
 *
 * `npm_execpath` is used when npm invoked this script (`npm test` / `npm run`),
 * so the exact same npm CLI runs the child process. Direct `node` invocation
 * falls back to the npm on PATH. `--offline` and `--ignore-scripts` guarantee
 * this stays local and never runs lifecycle scripts (so it cannot recurse into
 * prepublishOnly).
 * @param root - repository root.
 * @returns the parsed pack entry.
 */
async function runPack(root) {
	const npmArgs = ['pack', '--dry-run', '--json', '--ignore-scripts', '--offline'];
	const execPath = process.env.npm_execpath;
	let file;
	let args;
	if (typeof execPath === 'string' && /npm-cli\.[cm]?js$/i.test(execPath.replaceAll('\\', '/'))) {
		file = process.execPath;
		args = [execPath, ...npmArgs];
	} else if (process.platform === 'win32') {
		file = process.env.ComSpec || 'cmd.exe';
		args = ['/d', '/s', '/c', 'npm', ...npmArgs];
	} else {
		file = 'npm';
		args = npmArgs;
	}
	const { stdout } = await execFileAsync(file, args, {
		cwd: root,
		encoding: 'utf8',
		maxBuffer: 32 * 1024 * 1024,
		windowsHide: true,
		env: {
			...process.env,
			npm_config_audit: 'false',
			npm_config_fund: 'false',
			npm_config_update_notifier: 'false',
		},
	});
	const parsed = parsePackJson(stdout);
	const entry = Array.isArray(parsed) ? parsed[0] : undefined;
	if (entry === undefined || entry === null || !Array.isArray(entry.files)) {
		throw new Error('npm pack --json returned no file list');
	}
	return entry;
}

/**
 * Collect repository files matching one directory/extension pair.
 * @param root - repository root.
 * @param directory - repository-relative directory.
 * @param extension - required suffix.
 * @returns repository-relative POSIX paths.
 */
async function listRuntimeFiles(root, directory, extension) {
	try {
		const entries = await readdir(join(root, directory), { withFileTypes: true });
		return entries
			.filter(entry => entry.isFile() && entry.name.endsWith(extension))
			.map(entry => `${directory}/${entry.name}`)
			.sort();
	} catch {
		return [];
	}
}

/**
 * Run every release-readiness check without touching git history or the registry.
 * @param options - `{ root, pack }`; `pack: false` skips the dry-run pack step.
 * @returns `{ ok, checks, pack }`.
 */
export async function runReleaseChecks(options = {}) {
	const root = options.root ?? ROOT;
	const withPack = options.pack !== false;
	const checks = [];
	/**
	 * Record one check.
	 * @param id - stable check id.
	 * @param ok - pass/fail.
	 * @param detail - short evidence string.
	 * @returns the boolean result.
	 */
	const add = (id, ok, detail) => {
		checks.push({ id, ok: ok === true, detail: detail ?? '' });
		return ok === true;
	};

	const raw = {
		manifest: await readText(join(root, 'package.json')),
		lock: await readText(join(root, 'package-lock.json')),
		readme: await readText(join(root, 'README.md')),
		changelog: await readText(join(root, 'CHANGELOG.md')),
		detail: await readText(join(root, 'docs/DETAIL.md')),
		license: await readText(join(root, 'LICENSE')),
		gitignore: await readText(join(root, '.gitignore')),
		client: await readText(join(root, 'client.js')),
		patch: await readText(join(root, 'cordis.patch.yml')),
		workflow: await readText(join(root, '.github/workflows/ci.yml')),
		zh: await readText(join(root, 'locale/zh.json')),
		en: await readText(join(root, 'locale/en.json')),
	};
	const pkg = parseJsonOrNull(raw.manifest) ?? {};
	const lock = parseJsonOrNull(raw.lock);
	const readme = raw.readme ?? '';
	const changelog = raw.changelog ?? '';
	const detail = raw.detail ?? '';
	const workflow = raw.workflow ?? '';

	const libFiles = await listRuntimeFiles(root, 'lib', '.js');
	const localeFiles = await listRuntimeFiles(root, 'locale', '.json');
	const screenshotFiles = await listRuntimeFiles(root, 'assets/screenshots', '.png');
	const docFiles = await listRuntimeFiles(root, 'docs', '.md');
	const requiredFiles = [
		'package.json',
		'README.md',
		'CHANGELOG.md',
		'LICENSE',
		'index.js',
		'client.js',
		'cordis.patch.yml',
		'icon.svg',
		...libFiles,
		...localeFiles,
		...screenshotFiles,
		...docFiles,
	];

	add(
		'manifest-identity',
		pkg.name === PACKAGE_NAME && pkg.version === RELEASE_VERSION,
		`${pkg.name ?? '(missing name)'}@${pkg.version ?? '(missing version)'}`,
	);

	const exportKeys = Object.keys(pkg.exports ?? {});
	const exportsMatch = exportKeys.length === Object.keys(EXPECTED_EXPORTS).length
		&& Object.entries(EXPECTED_EXPORTS).every(([key, value]) => pkg.exports?.[key] === value);
	const exportTargets = [pkg.exports?.['.'], pkg.exports?.['./client'], pkg.exports?.['./icon']]
		.filter(target => typeof target === 'string');
	const exportMissing = [];
	for (const target of exportTargets) {
		if (!(await exists(join(root, target)))) exportMissing.push(target);
	}
	const localeExportOk = pkg.exports?.['./locale/*.json'] === './locale/*.json' && localeFiles.length > 0;
	add(
		'manifest-exports',
		exportsMatch && exportMissing.length === 0 && localeExportOk,
		exportMissing.length > 0 ? `missing export targets: ${exportMissing.join(', ')}` : exportKeys.join(', '),
	);

	const patchText = raw.patch ?? '';
	const patchOk = pkg.dsh?.bundle?.patch === './cordis.patch.yml'
		&& patchText.includes('id: usage-quota')
		&& patchText.includes(PACKAGE_NAME)
		&& pkg.dsh?.client?.platform === 'web';
	add('manifest-dsh-surface', patchOk, 'dsh.bundle.patch -> cordis.patch.yml, dsh.client.platform=web, patch names the scoped package');

	const filesField = Array.isArray(pkg.files) ? pkg.files : [];
	const filesSet = new Set(filesField);
	const missingFilesField = REQUIRED_FILES_FIELD.filter(entry => !filesSet.has(entry));
	const extraFilesField = filesField.filter(entry => !REQUIRED_FILES_FIELD.includes(entry));
	add(
		'manifest-files',
		missingFilesField.length === 0 && extraFilesField.length === 0,
		missingFilesField.length > 0 || extraFilesField.length > 0
			? `missing: ${missingFilesField.join(', ') || '-'}; unexpected: ${extraFilesField.join(', ') || '-'}`
			: `${filesField.length} allowlist entries; runtime payload only`,
	);

	const devDependencies = pkg.devDependencies ?? {};
	const runtimeDependencyFields = ['dependencies', 'peerDependencies', 'optionalDependencies'];
	const runtimeDependencies = runtimeDependencyFields.filter(field => Object.keys(pkg[field] ?? {}).length > 0);
	const devKeys = Object.keys(devDependencies);
	const eslintPinned = devDependencies.eslint === ESLINT_VERSION;
	const enginesOk = pkg.engines?.dsh === ENGINES_DSH && pkg.type === 'module';
	add(
		'manifest-dependencies-engines',
		runtimeDependencies.length === 0 && devKeys.length === 1 && devKeys[0] === 'eslint' && eslintPinned && enginesOk,
		`runtime deps: ${runtimeDependencies.join(', ') || 'none'}; devDependencies: ${JSON.stringify(devDependencies)}; engines.dsh: ${pkg.engines?.dsh ?? '(missing)'}`,
	);

	const licenseText = raw.license ?? '';
	const licenseOk = pkg.license === 'MIT'
		&& licenseText.includes('MIT License')
		&& licenseText.includes('Permission is hereby granted, free of charge')
		&& readme.includes('MIT');
	add('license', licenseOk, `package.json license=${pkg.license ?? '(missing)'}; LICENSE text present=${licenseText.length > 0}`);

	const ignoreLines = (raw.gitignore ?? '').split(/\r?\n/).map(line => line.trim());
	const requiredIgnores = ['/node_modules/', '/.code-review/', '.env', '.env.*', '*.tgz', '/tmp/'];
	const missingIgnores = requiredIgnores.filter(pattern => !ignoreLines.includes(pattern));
	add(
		'gitignore-hygiene',
		raw.gitignore !== null && missingIgnores.length === 0,
		missingIgnores.length > 0 ? `missing patterns: ${missingIgnores.join(', ')}` : 'ignores node_modules, .code-review, .env*, *.tgz and tmp',
	);

	const lockRoot = lock?.packages?.[''];
	const lockEslint = lock?.packages?.['node_modules/eslint'];
	const lockOk = lock !== null
		&& lock.lockfileVersion === 3
		&& lock.name === PACKAGE_NAME
		&& lock.version === RELEASE_VERSION
		&& lockRoot?.name === PACKAGE_NAME
		&& lockRoot?.version === RELEASE_VERSION
		&& lockRoot?.devDependencies?.eslint === devDependencies.eslint
		&& lockEslint?.version === ESLINT_VERSION
		&& lockEslint?.dev === true;
	add(
		'version-lockfile',
		lockOk,
		lock === null
			? 'package-lock.json missing or unreadable'
			: `lockfileVersion=${lock.lockfileVersion}; root ${lockRoot?.name}@${lockRoot?.version}; eslint ${lockEslint?.version ?? '(missing)'}`,
	);

	const scripts = pkg.scripts ?? {};
	const scriptMismatches = Object.entries(EXPECTED_SCRIPTS)
		.filter(([name, command]) => scripts[name] !== command)
		.map(([name]) => name);
	const testCoversBuild = typeof scripts.test === 'string'
		&& scripts.test.includes('build-client.mjs --check')
		&& scripts.test.includes('node --test');
	const prepublishGated = typeof scripts.prepublishOnly === 'string'
		&& /\bcheck:release\b/.test(scripts.prepublishOnly)
		&& /\blint\b/.test(scripts.prepublishOnly)
		&& /\btest\b/.test(scripts.prepublishOnly)
		&& !/\bpublish\b/.test(scripts.prepublishOnly.replaceAll('prepublishOnly', '').replaceAll('npm publish', ''));
	add(
		'scripts-gates',
		scriptMismatches.length === 0 && testCoversBuild && prepublishGated,
		scriptMismatches.length > 0
			? `unexpected scripts: ${scriptMismatches.join(', ')}`
			: 'test runs build:check; prepublishOnly runs check:release + lint + test',
	);

	const workflowChecks = {
		pullRequest: /^\s*pull_request:/m.test(workflow),
		checkout: /uses:\s*actions\/checkout@/.test(workflow),
		setupNode: /uses:\s*actions\/setup-node@/.test(workflow),
		nodeMajor: new RegExp(`node-version:\\s*['"]?${CI_NODE_MAJOR}(?:\\.x|\\.0\\.0)?['"]?`).test(workflow),
		npmCi: /\bnpm ci\b/.test(workflow),
		lint: /\bnpm run lint\b/.test(workflow),
		buildCheck: /\bnpm run build:check\b/.test(workflow),
		test: /\bnpm test\b/.test(workflow),
		releaseCheck: /\bnpm run check:release\b/.test(workflow),
		readOnly: !FORBIDDEN_WORKFLOW_ACTIONS.some(pattern => pattern.test(workflow)),
	};
	const workflowFailed = Object.entries(workflowChecks).filter(([, ok]) => !ok).map(([name]) => name);
	add(
		'ci-workflow',
		raw.workflow !== null && workflowFailed.length === 0,
		workflowFailed.length > 0
			? `ci.yml missing/failed: ${workflowFailed.join(', ')}`
			: `CI on PR/push: npm ci, lint, build:check, test, check:release on Node ${CI_NODE_MAJOR}; no publish steps`,
	);

	const registration = /window\.__ModuleLoader__\.load\(\s*\{\s*id:\s*(['"])([^'"]+)\1/.exec(raw.client ?? '');
	const clientId = registration?.[2];
	add(
		'client-registration-id',
		clientId === PACKAGE_NAME,
		`client.js registers ${clientId ?? '(id not found)'}; package name is ${PACKAGE_NAME}`,
	);

	const zh = parseJsonOrNull(raw.zh);
	const en = parseJsonOrNull(raw.en);
	const localeOk = [zh, en].every(locale => typeof locale?.meta?.title === 'string'
		&& locale.meta.title.length > 0
		&& typeof locale.meta.description === 'string'
		&& locale.meta.description.length > 0
		&& locale.meta.detail === 'docs/DETAIL.md');
	add('locale-metadata', localeOk, 'zh/en meta.title, meta.description and meta.detail=docs/DETAIL.md');

	const releaseState = detectReleaseState(readme, changelog, detail);
	add(
		'release-state-consistent',
		releaseState !== 'inconsistent',
		`README/CHANGELOG/DETAIL release state: ${releaseState}`,
	);

	const candidateReadmeOk = readme.includes(CANDIDATE_NOTICE)
		&& readme.includes(LAST_PUBLISHED_SPEC)
		&& readme.includes(LAST_PUBLISHED_TAG_URL)
		&& readme.includes(LAST_PUBLISHED_ASSET)
		&& readme.includes(LAST_PUBLISHED_NOTICE)
		&& readme.includes('从本地工作区安装（2.0.0 候选')
		&& readme.includes('从 npm 安装（1.1.3 已发布）')
		&& readme.includes('从 GitHub Release v1.1.3 安装')
		&& readme.includes('从源码安装')
		&& !readme.includes(RELEASE_SPEC)
		&& !readme.includes(`GitHub Release v${RELEASE_VERSION}`)
		&& !readme.includes(`GitHub Release v${RELEASE_VERSION} 与 npm ${RELEASE_VERSION} 均已发布`)
		&& !readme.includes(`npm ${RELEASE_VERSION} 已发布`);
	const publishedReadmeOk = readme.includes(PUBLISHED_NOTICE)
		&& readme.includes(RELEASE_TAG_URL)
		&& readme.includes(RELEASE_ASSET)
		&& readme.includes(RELEASE_SPEC)
		&& readme.includes(`dsh plugin --profile <profile> add ${RELEASE_SPEC}`)
		&& readme.includes(`从 npm 安装（${RELEASE_VERSION} 已发布）`)
		&& readme.includes(`从 GitHub Release v${RELEASE_VERSION} 安装`)
		&& readme.includes('从源码安装')
		&& readme.includes(`git clone --branch v${RELEASE_VERSION} https://github.com/Aixineiar/dsh-usage-quota.git`)
		&& readme.includes(LAST_PUBLISHED_SPEC)
		&& readme.includes(LAST_PUBLISHED_TAG_URL)
		&& readme.includes(LAST_PUBLISHED_ASSET)
		&& readme.includes(LAST_PUBLISHED_NOTICE)
		&& !readme.includes(CANDIDATE_MARKER)
		&& !readme.includes('从本地工作区安装（2.0.0 候选')
		&& !readme.includes('已发布的最新版本仍是 1.1.3')
		&& !readme.includes('2.0.0 尚未发布到 npm')
		&& !readme.includes('2.0.0 尚未打 tag');
	const readmeCommonOk = readme.includes(ENGINES_DSH)
		&& readme.includes(DEPRECATION_MESSAGE)
		&& readme.includes(LAST_PUBLISHED_TGZ_SHA256)
		&& readme.includes(LAST_PUBLISHED_NPM_INTEGRITY)
		&& readme.includes('362,037 字节')
		&& readme.includes('npm deprecate')
		&& readme.includes('已发布字节不可变')
		&& !readme.includes(`${PACKAGE_NAME}@1.1.2`)
		&& !readme.includes('**npm 上还没有 1.1.3**')
		&& !readme.includes('**npm 1.1.3 尚未发布**')
		&& readme.includes('npm run check:release');
	const readmeOk = readmeCommonOk
		&& (releaseState === 'candidate' ? candidateReadmeOk : releaseState === 'published' && publishedReadmeOk);
	add(
		'readme-release-status',
		readmeOk,
		readmeOk
			? `README is coherent with state=${releaseState} for ${ENGINES_DSH}; ${LAST_PUBLISHED_VERSION} history, deprecation and immutable-snapshot notes recorded`
			: `README must match state=${releaseState}: candidate docs need the unpublished notice, no ${RELEASE_SPEC} install example and the 1.1.3 history; published docs need "${PUBLISHED_NOTICE}", ${RELEASE_TAG_URL}, ${RELEASE_SPEC}, ${RELEASE_ASSET}, the v${RELEASE_VERSION} install headings and no candidate-only wording; both need ${ENGINES_DSH}, 1.1.3 history, deprecation and immutable-snapshot notes`,
	);

	const changelogHead = /^## \[2\.0\.0\]/m.exec(changelog);
	const previousEntry = /^## \[1\.1\.3\]/m.exec(changelog);
	const releaseSection = previousEntry === null ? '' : changelog.slice(0, previousEntry.index);
	const candidateChangelogOk = releaseSection.includes(CANDIDATE_NOTICE)
		&& !releaseSection.includes(PUBLISHED_NOTICE);
	const publishedChangelogOk = releaseSection.includes(PUBLISHED_NOTICE)
		&& !releaseSection.includes(CANDIDATE_MARKER);
	const changelogOk = changelogHead !== null
		&& previousEntry !== null
		&& changelogHead.index < previousEntry.index
		&& releaseSection.includes(ENGINES_DSH)
		&& releaseSection.includes('connection:authentication')
		&& /GitHub Release 与 npm 1\.1\.3 均已发布/.test(changelog)
		&& /npm 1\.1\.2 已弃用/.test(changelog)
		&& changelog.includes(DEPRECATION_MESSAGE)
		&& !/GitHub Release 已发布；npm 1\.1\.3 未发布/.test(changelog)
		&& (releaseState === 'candidate' ? candidateChangelogOk : releaseState === 'published' && publishedChangelogOk);
	add(
		'changelog-version',
		changelogOk,
		changelogOk
			? `CHANGELOG.md opens with the 2.0.0 ${releaseState} entry for ^0.4.0-alpha.1 and connection:authentication; 1.1.3/1.1.2 publication history stays below`
			: `CHANGELOG.md needs a 2.0.0 entry matching state=${releaseState} (candidate: "${CANDIDATE_NOTICE}"; published: "${PUBLISHED_NOTICE}") with ^0.4.0-alpha.1 and connection:authentication before the 1.1.3 entry; the 1.1.3 publication/deprecation history must stay truthful`,
	);

	let packEntry = null;
	let packError = null;
	if (withPack) {
		try {
			packEntry = await runPack(root);
		} catch (error) {
			packError = error;
		}
	}

	const packedSet = new Set(Array.isArray(packEntry?.files) ? packEntry.files.map(file => file.path) : []);
	const links = [
		['README.md', readme],
		['docs/DETAIL.md', detail],
		['CHANGELOG.md', changelog],
	];
	const linkProblems = [];
	for (const [source, markdown] of links) {
		for (const link of markdownLinks(markdown)) {
			if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(link) || link.startsWith('#')) continue;
			const clean = link.replace(/^<|>$/g, '').split('#')[0].split('?')[0];
			if (clean === '') continue;
			let decoded;
			try {
				decoded = decodeURIComponent(clean);
			} catch {
				linkProblems.push(`${source} -> ${link} (bad encoding)`);
				continue;
			}
			const target = resolve(root, dirname(source), decoded);
			const relativePath = relative(root, target).split(sep).join('/');
			if (relativePath.startsWith('..')) {
				linkProblems.push(`${source} -> ${link} (outside the repository)`);
			} else if (!(await exists(target))) {
				linkProblems.push(`${source} -> ${link} (missing)`);
			} else if (packEntry !== null && !packedSet.has(relativePath)) {
				linkProblems.push(`${source} -> ${link} (target is not packed)`);
			}
		}
	}
	add(
		'docs-links',
		linkProblems.length === 0,
		linkProblems.length > 0 ? linkProblems.join('; ') : 'README/DETAIL/CHANGELOG relative links resolve to packed files',
	);

	let packSummary = null;
	if (withPack) {
		if (packError !== null) {
			add('pack-dry-run', false, packError instanceof Error ? packError.message : String(packError));
		} else {
			add('pack-dry-run', true, `npm pack --dry-run --json --ignore-scripts --offline: ${packEntry.files.length} files`);
			const identityOk = packEntry.name === PACKAGE_NAME
				&& packEntry.version === RELEASE_VERSION
				&& typeof packEntry.filename === 'string'
				&& packEntry.filename.includes(RELEASE_VERSION)
				&& packEntry.entryCount === packEntry.files.length;
			add(
				'pack-identity',
				identityOk,
				`${packEntry.name}@${packEntry.version} -> ${packEntry.filename} (entryCount ${packEntry.entryCount}/${packEntry.files.length})`,
			);
			const audit = auditPackEntries(packEntry, requiredFiles);
			add(
				'pack-contents',
				audit.missing.length === 0 && audit.unexpected.length === 0 && requiredFiles.length > 0,
				audit.missing.length > 0 || audit.unexpected.length > 0
					? `missing: ${audit.missing.join(', ') || '-'}; unexpected: ${audit.unexpected.join(', ') || '-'}`
					: `${audit.files.length} files: runtime payload only (no tests, scripts, client/src, .github, .code-review or node_modules)`,
			);
			const privateFindings = [];
			for (const path of audit.files) {
				if (!TEXT_EXTENSIONS.some(extension => path.endsWith(extension))) continue;
				const text = await readText(join(root, path));
				if (text === null) continue;
				for (const id of findPrivateData(text)) privateFindings.push(`${path}: ${id}`);
			}
			add(
				'pack-privacy',
				privateFindings.length === 0,
				privateFindings.length > 0 ? `potential private data: ${privateFindings.join(', ')}` : 'no credential patterns or local user paths in packed text files',
			);
			packSummary = {
				name: packEntry.name,
				version: packEntry.version,
				filename: packEntry.filename,
				size: packEntry.size,
				unpackedSize: packEntry.unpackedSize,
				entryCount: packEntry.entryCount,
				files: audit.files,
			};
		}
	}

	return { ok: checks.every(check => check.ok), checks, pack: packSummary };
}

/**
 * Format the human-readable CLI summary.
 * @param report - result of `runReleaseChecks`.
 * @returns multi-line text.
 */
function formatReport(report) {
	const lines = report.checks.map(check => `${check.ok ? 'PASS' : 'FAIL'} ${check.id}${check.detail === '' ? '' : ` — ${check.detail}`}`);
	const failed = report.checks.filter(check => !check.ok).length;
	lines.push('');
	lines.push(report.ok ? `release readiness: PASS (${report.checks.length} checks)` : `release readiness: FAIL (${failed}/${report.checks.length} checks)`);
	if (report.pack !== null) {
		lines.push(`pack (dry-run only, nothing published): ${report.pack.filename} — ${report.pack.entryCount} files, ${report.pack.size} B packed / ${report.pack.unpackedSize} B unpacked`);
	}
	return lines.join('\n');
}

/** Run the CLI. */
async function main() {
	const args = new Set(process.argv.slice(2));
	const report = await runReleaseChecks({ pack: !args.has('--no-pack') });
	if (args.has('--json')) console.log(JSON.stringify(report, null, 2));
	else console.log(formatReport(report));
	if (!report.ok) process.exitCode = 1;
}

const invokedDirectly = typeof process.argv[1] === 'string' && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) await main();

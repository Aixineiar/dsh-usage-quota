/**
 * Release-readiness and documentation-contract checks for 2.0.0. The docs may
 * be in either coherent state — the local unpublished candidate or the
 * published 2.0.0 release — and README, CHANGELOG and DETAIL must agree on the
 * same state. In both states the 1.1.3 publication history, npm 1.1.2
 * deprecation and npm 1.1.3 tarball's immutable pre-publish docs stay recorded.
 *
 * The heavy lifting lives in `scripts/check-release-readiness.mjs`: it runs
 * the real dry-run pack once (read-only, offline, `--ignore-scripts`) and
 * checks the manifest, lockfile, CI workflow, README example and packed
 * contents. The focused tests below keep each contract visible and add
 * negative cases for the pack audit and the privacy scan.
 *
 * Nothing here reads `.env*`, credentials or a user profile, and nothing
 * publishes, pushes or writes outside Node's temporary directories.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
	CANDIDATE_MARKER,
	CANDIDATE_NOTICE,
	CI_NODE_MAJOR,
	DEPRECATION_MESSAGE,
	ENGINES_DSH,
	ESLINT_VERSION,
	EXPECTED_SCRIPTS,
	LAST_PUBLISHED_ASSET,
	LAST_PUBLISHED_NPM_INTEGRITY,
	LAST_PUBLISHED_NOTICE,
	LAST_PUBLISHED_SPEC,
	LAST_PUBLISHED_TAG_URL,
	LAST_PUBLISHED_TGZ_SHA256,
	LAST_PUBLISHED_VERSION,
	PACKAGE_NAME,
	PUBLISHED_NOTICE,
	RELEASE_ASSET,
	RELEASE_SPEC,
	RELEASE_TAG_URL,
	RELEASE_VERSION,
	auditPackEntries,
	detectReleaseState,
	findPrivateData,
	parsePackJson,
	runReleaseChecks,
} from '../scripts/check-release-readiness.mjs';

const root = new URL('..', import.meta.url);

/**
 * Read one repository file.
 * @param path - repository-relative path.
 * @returns file text.
 */
function read(path) {
	return readFile(new URL(path, root), 'utf8');
}

const [manifestText, lockText, readme, detail, changelog, license, gitignore, workflow, report] = await Promise.all([
	read('package.json'),
	read('package-lock.json'),
	read('README.md'),
	read('docs/DETAIL.md'),
	read('CHANGELOG.md'),
	read('LICENSE'),
	read('.gitignore'),
	read('.github/workflows/ci.yml'),
	runReleaseChecks(),
]);
const manifest = JSON.parse(manifestText);
const lock = JSON.parse(lockText);
const docs = `${readme}\n${detail}`;
const state = detectReleaseState(readme, changelog, detail);

test('the local release gate passes every check', () => {
	const failed = report.checks.filter(check => !check.ok);
	assert.deepEqual(
		failed,
		[],
		`failed release checks: ${failed.map(check => `${check.id} (${check.detail})`).join('; ')}`,
	);
	assert.equal(report.ok, true);
	assert.ok(report.checks.length >= 15, 'the gate should keep its full set of checks');
	assert.ok(report.pack !== null, 'npm pack --dry-run --json --ignore-scripts --offline must produce a listing');
});

test('package and lockfile agree on the 2.0.0 release', () => {
	assert.equal(manifest.name, PACKAGE_NAME);
	assert.equal(manifest.version, RELEASE_VERSION);
	assert.equal(manifest.version, '2.0.0');
	assert.equal(manifest.license, 'MIT');
	assert.equal(manifest.engines.dsh, ENGINES_DSH);
	assert.equal(manifest.engines.dsh, '^0.4.0-alpha.1');
	assert.equal(manifest.devDependencies.eslint, ESLINT_VERSION);
	assert.equal(Object.keys(manifest.devDependencies).length, 1, 'eslint is the only devDependency');
	for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
		assert.equal(manifest[field], undefined, `the runtime must stay dependency-free (${field})`);
	}
	assert.equal(lock.name, PACKAGE_NAME);
	assert.equal(lock.version, RELEASE_VERSION);
	assert.equal(lock.lockfileVersion, 3);
	assert.equal(lock.packages[''].version, RELEASE_VERSION);
	assert.equal(lock.packages[''].devDependencies.eslint, ESLINT_VERSION);
	assert.equal(lock.packages['node_modules/eslint'].version, ESLINT_VERSION);
	assert.equal(lock.packages['node_modules/eslint'].dev, true);
});

test('npm scripts wire build freshness, lint and the local release gate', () => {
	assert.deepEqual(manifest.scripts, { ...EXPECTED_SCRIPTS });
	assert.match(manifest.scripts.test, /^node scripts\/build-client\.mjs --check && node --test$/);
	assert.match(manifest.scripts['build:check'], /build-client\.mjs --check$/);
	assert.equal(manifest.scripts.lint, 'eslint .');
	assert.match(manifest.scripts['check:release'], /node scripts\/check-release-readiness\.mjs$/);
	assert.match(manifest.scripts.prepublishOnly, /npm run check:release && npm run lint && npm test/);
	assert.doesNotMatch(Object.values(manifest.scripts).join('\n'), /npm publish|gh release|git push/);
});

test('CI pins Node 24 and runs every gate without publishing', () => {
	assert.equal(CI_NODE_MAJOR, 24);
	assert.match(workflow, /node-version:\s*24\.x/);
	assert.match(workflow, /on:\s*\n\s*push:/);
	assert.match(workflow, /pull_request:/);
	assert.match(workflow, /permissions:\s*\n\s*contents:\s*read/);
	assert.match(workflow, /uses:\s*actions\/checkout@/);
	assert.match(workflow, /uses:\s*actions\/setup-node@/);
	const steps = ['npm ci', 'npm run lint', 'npm run build:check', 'npm test', 'npm run check:release'];
	const positions = steps.map(step => workflow.indexOf(`run: ${step}`));
	for (const [index, position] of positions.entries()) {
		assert.notEqual(position, -1, `CI is missing the step: ${steps[index]}`);
		if (index > 0) assert.ok(position > positions[index - 1], `${steps[index]} must run after ${steps[index - 1]}`);
	}
	assert.doesNotMatch(workflow, /npm publish|npm deprecate|gh release|git push/i);
});

test('the packed payload is the runtime allowlist only', () => {
	assert.ok(report.pack !== null);
	const files = report.pack.files;
	assert.equal(report.pack.entryCount, files.length);
	const required = [
		'package.json',
		'README.md',
		'CHANGELOG.md',
		'LICENSE',
		'index.js',
		'client.js',
		'cordis.patch.yml',
		'icon.svg',
		'docs/DETAIL.md',
		'locale/zh.json',
		'locale/en.json',
		'assets/screenshots/overview.png',
		'assets/screenshots/activity.png',
		'assets/screenshots/pricing-settings.png',
		'lib/snapshot.js',
		'lib/prices.js',
	];
	for (const path of required) assert.ok(files.includes(path), `tarball is missing ${path}`);
	assert.ok(files.includes('docs/RELEASING.md'), 'tarball must include the release runbook');
	for (const path of files) {
		assert.doesNotMatch(
			path,
			/^(?:test|scripts|client\/src|\.github|\.code-review|node_modules|tmp)\//,
			`development-only path leaked into the tarball: ${path}`,
		);
		assert.doesNotMatch(
			path,
			/(?:^|\/)(?:package-lock\.json|eslint\.config\.js|\.env[^/]*|\.git[^/]*)$/,
			`repository-only file leaked into the tarball: ${path}`,
		);
		assert.doesNotMatch(path, /\.tgz$|\.log$/);
	}
	assert.equal(files.length, new Set(files).size, 'pack listing must not contain duplicates');
});

test('the pack audit rejects extra files and reports missing runtime files', () => {
	const audit = auditPackEntries(
		{ files: [{ path: 'index.js' }, { path: 'test/leak.test.mjs' }, { path: '.env' }, { path: 'client/src/apply.js' }] },
		['index.js', 'client.js'],
	);
	assert.deepEqual(audit.missing, ['client.js']);
	assert.deepEqual(audit.unexpected, ['test/leak.test.mjs', '.env', 'client/src/apply.js']);
	assert.deepEqual(auditPackEntries({ files: [{ path: 'index.js' }, { path: 'client.js' }] }, ['index.js', 'client.js']).unexpected, []);
});

test('the privacy scan detects synthetic secrets and local user paths', () => {
	assert.deepEqual(findPrivateData('普通文本：$DSH_HOME/storages/usage-quota-prices.json'), []);
	assert.ok(findPrivateData(`Authorization: Bearer ${'a'.repeat(24)}`).includes('bearer-token'));
	assert.ok(findPrivateData(['-----BEGIN ', 'PRIVATE KEY-----'].join('')).includes('private-key-block'));
	assert.ok(findPrivateData(`sk-${'x'.repeat(24)}`).includes('sk-api-key'));
	assert.ok(findPrivateData('C:\\Users\\Alice\\project\\config.json').includes('windows-user-path'));
	assert.ok(findPrivateData('source lives in /home/alice/project/file.js').includes('unix-user-home'));
});

test('README follows the same 2.0.0 release state as CHANGELOG and DETAIL', () => {
	assert.ok(state === 'candidate' || state === 'published', `docs must be a coherent release state, got ${state}`);
	assert.ok(readme.includes(ENGINES_DSH), 'README must state the DSH 0.4 compatibility requirement');
	assert.ok(readme.includes(LAST_PUBLISHED_SPEC), 'README must keep the last published scoped npm spec');
	assert.ok(readme.includes(LAST_PUBLISHED_VERSION), 'README must name the last published version');
	assert.ok(readme.includes(LAST_PUBLISHED_TAG_URL), 'README must link the last published GitHub Release');
	assert.ok(readme.includes(LAST_PUBLISHED_ASSET), 'README must name the last published Release tarball asset');
	assert.ok(readme.includes(LAST_PUBLISHED_NOTICE), 'README must state GitHub and npm 1.1.3 are published and npm 1.1.2 is deprecated');
	assert.ok(readme.includes(DEPRECATION_MESSAGE), 'README must record the npm deprecation message placed on 1.1.2');
	assert.ok(readme.includes(LAST_PUBLISHED_TGZ_SHA256), 'README must record the shared tarball SHA-256');
	assert.ok(readme.includes(LAST_PUBLISHED_NPM_INTEGRITY), 'README must record the npm integrity of the same tarball');
	assert.ok(readme.includes('362,037 字节'), 'README must record the shared tarball size');
	assert.ok(!readme.includes(`${PACKAGE_NAME}@1.1.2`), 'README must not present the deprecated 1.1.2 artifact as an install example');
	assert.ok(!readme.includes('**npm 上还没有 1.1.3**'));
	assert.ok(!readme.includes('**npm 1.1.3 尚未发布**'));
	assert.ok(readme.includes('已发布字节不可变'), 'README must record that the npm tarball docs are an immutable pre-publish snapshot');
	assert.match(readme, /npm publish/);
	assert.match(readme, /npm deprecate/);
	assert.match(readme, /真实浏览器端到端/);
	assert.match(readme, /临时 `DSH_HOME`/);
	assert.match(readme, /从源码安装/);
	if (state === 'candidate') {
		assert.ok(readme.includes(CANDIDATE_NOTICE), 'README must state 2.0.0 is a local unpublished candidate');
		assert.ok(!readme.includes(`${PACKAGE_NAME}@${RELEASE_VERSION}`), 'candidate README must not present 2.0.0 as an installable npm spec');
		assert.ok(!readme.includes(`GitHub Release v${RELEASE_VERSION}`), 'candidate README must not name an unpublished GitHub Release');
		assert.ok(!readme.includes(`GitHub Release v${RELEASE_VERSION} 与 npm ${RELEASE_VERSION} 均已发布`), 'candidate README must not claim 2.0.0 is published');
		assert.ok(!readme.includes(`npm ${RELEASE_VERSION} 已发布`), 'candidate README must not claim npm 2.0.0 is published');
		assert.match(readme, /从 npm 安装（1\.1\.3 已发布）/);
		assert.match(readme, /从 GitHub Release v1\.1\.3 安装/);
		assert.match(readme, /从本地工作区安装（2\.0\.0 候选/);
		assert.match(readme, /v1\.1\.3/);
		assert.match(readme, /GitHub 上仍只保留 `v1\.1\.3` Release/);
	} else {
		assert.ok(readme.includes(PUBLISHED_NOTICE), 'published README must carry the published notice');
		assert.ok(readme.includes(RELEASE_SPEC), 'published README must present the published scoped npm spec');
		assert.ok(readme.includes(RELEASE_TAG_URL), 'published README must link the v2.0.0 GitHub Release');
		assert.ok(readme.includes(RELEASE_ASSET), 'published README must name the v2.0.0 Release tarball asset');
		assert.ok(readme.includes(`dsh plugin --profile <profile> add ${RELEASE_SPEC}`), 'published README must give the published npm install command');
		assert.match(readme, /从 npm 安装（2\.0\.0 已发布）/);
		assert.match(readme, /从 GitHub Release v2\.0\.0 安装/);
		assert.ok(readme.includes('git clone --branch v2.0.0 https://github.com/Aixineiar/dsh-usage-quota.git'));
		assert.ok(!readme.includes(CANDIDATE_MARKER), 'published README must not keep candidate-state wording');
		assert.ok(!readme.includes('已发布的最新版本仍是 1.1.3'), 'published README must not call 1.1.3 the latest published version');
		assert.ok(!readme.includes('从本地工作区安装（2.0.0 候选'), 'published README must not present the local candidate install block');
		assert.ok(!readme.includes('2.0.0 尚未发布到 npm'), 'published README must not say npm 2.0.0 is unpublished');
		assert.ok(!readme.includes('2.0.0 尚未打 tag'), 'published README must not say v2.0.0 is untagged');
	}
});

test('README and DETAIL describe the shipped UI, counting and archive semantics', () => {
	// D3-#1: no view switch, only session rows expand, custom is not a one-click template.
	assert.ok(!docs.includes('在「按模型 / 按会话 / 提供商统计」之间切换'));
	assert.ok(!docs.includes('三种汇总视图'));
	assert.ok(!docs.includes('都能一键套用'));
	assert.ok(docs.includes('只有按会话的行可以展开'));
	assert.match(docs, /自定义时段[^。]*不是可一键切换的模板/);

	// D3-#2: the sections DETAIL used to promise now exist in README.
	assert.match(readme, /## 价格文档字段/);
	assert.match(readme, /## 容量与性能上限/);
	assert.match(readme, /## 开发与测试/);
	assert.match(readme, /per-1M-tokens/);
	for (const field of ['`version`', '`currency`', '`unit`', '`models`', 'models[key].periods', '`default`', '`days`', '`allDay`', '`start`', '`end`', '`input`', '`output`', '`cacheRead`']) {
		assert.ok(readme.includes(field), `price-document fields must document ${field}`);
	}
	for (const command of ['npm ci', 'npm run lint', 'npm run build:check', 'npm run build', 'npm test', 'npm run check:release']) {
		assert.ok(readme.includes(command), `development section must list ${command}`);
	}
	assert.match(readme, /Node 24/);
	assert.match(readme, /10\.17\.0/);

	// D3-#3: reset only after disabling the plugin, then delete the three files.
	assert.match(detail, /先[^。\n]*停用[^。\n]*再删除/);
	assert.match(detail, /usage-quota-prices\.json/);
	assert.match(detail, /usage-quota-archive\.jsonl/);
	assert.match(detail, /usage-quota-recovered\.json/);

	// D-08 / D3-#4: every live session counts; partial means incomplete data, not a cap.
	assert.ok(docs.includes('全部活会话'));
	assert.ok(docs.includes('4000'));
	assert.ok(docs.includes('371'));
	assert.ok(!/最多处理?\s*400|最多\s*400\s*(?:个|条)?\s*会话|只取前\s*400|前\s*400\s*条|超过\s*400\s*会话/.test(docs));
	assert.match(docs, /`partial: true` 只表示数据未取全/);
	assert.match(docs, /`partial` \*\*不再\*\*表示会话数超限/);
	assert.match(docs, /读取失败、估算超时或首启回填未完成/);

	// D3-#5: total usage is explicitly four classes; cacheWrite is counted but never priced.
	assert.ok(docs.includes('总用量 = 未缓存输入 + 输出 + 缓存读 + 缓存写入'));
	assert.match(docs, /缓存写入[^。\n]*只统计、不参与(?:金额计算|计价)/);

	// D3-#6: archived live sessions count in both modes; the switch only folds back exited logs.
	assert.ok(docs.includes('两种模式'));
	assert.ok(docs.includes('仅现存'));
	assert.match(docs, /只决定是否额外折回/);
	assert.match(docs, /已经不在宿主/);

	// Q-03: price semantics and failure contract.
	assert.match(docs, /default[^。\n]*归零/);
	assert.ok(docs.includes('prices-unreadable'));
	assert.ok(docs.includes('422'));
	assert.match(docs, /禁用保存/);
	assert.match(docs, /串行/);
	assert.match(docs, /原子/);
});

test('CHANGELOG opens with the 2.0.0 entry in the detected release state and keeps the 1.1.3 publication history', () => {
	const head = /^## \[2\.0\.0\]/m.exec(changelog);
	const previous = /^## \[1\.1\.3\]/m.exec(changelog);
	const section = previous === null ? '' : changelog.slice(0, previous.index);
	assert.ok(head !== null, 'CHANGELOG needs a 2.0.0 entry');
	assert.ok(previous !== null, 'CHANGELOG keeps the 1.1.3 entry');
	assert.ok(head.index < previous.index, '2.0.0 must be the newest entry');
	assert.ok(state === 'candidate' || state === 'published', `docs must be a coherent release state, got ${state}`);
	if (state === 'candidate') {
		assert.ok(section.includes(CANDIDATE_NOTICE), 'candidate 2.0.0 entry must carry the unpublished notice');
		assert.ok(!section.includes(PUBLISHED_NOTICE), 'candidate 2.0.0 entry must not claim publication');
		assert.ok(!changelog.includes('GitHub Release 与 npm 2.0.0 均已发布'));
	} else {
		assert.ok(section.includes(PUBLISHED_NOTICE), 'published 2.0.0 entry must carry the published notice');
		assert.ok(!section.includes(CANDIDATE_MARKER), 'published 2.0.0 entry must not keep candidate wording');
	}
	assert.ok(section.includes(ENGINES_DSH), '2.0.0 entry must record the DSH range');
	assert.ok(section.includes('connection:authentication'), '2.0.0 entry must record the migrated associated service key');
	assert.match(changelog, /GitHub Release 与 npm 1\.1\.3 均已发布；npm 1\.1\.2 已弃用/);
	assert.ok(changelog.includes(DEPRECATION_MESSAGE));
	assert.ok(!changelog.includes('GitHub Release 已发布；npm 1.1.3 未发布'));
	assert.match(changelog, /npm publish/);
	assert.ok(changelog.includes('已发布字节不可变'));
	assert.match(changelog, /4000/);
	assert.match(changelog, /旧 GitHub Releases/);
	assert.match(changelog, /v1\.1\.1/);
	assert.match(changelog, /v1\.1\.2/);
});

test('license and ignore rules stay in place', () => {
	assert.equal(manifest.license, 'MIT');
	assert.ok(license.includes('MIT License'));
	assert.ok(license.includes('Permission is hereby granted, free of charge'));
	for (const pattern of ['/.code-review/', '/node_modules/', '.env', '.env.*', '*.tgz', '/tmp/']) {
		assert.ok(gitignore.split(/\r?\n/).map(line => line.trim()).includes(pattern), `.gitignore must keep ${pattern}`);
	}
});

test('pack JSON parsing tolerates notices around the array', () => {
	assert.deepEqual(parsePackJson('[{"name":"x","version":"1.0.0","files":[]}]\n'), [{ name: 'x', version: '1.0.0', files: [] }]);
	assert.deepEqual(parsePackJson('npm notice\n[{"name":"x","files":[]}]\n'), [{ name: 'x', files: [] }]);
	assert.throws(() => parsePackJson('not json'), /did not print a JSON array/);
});

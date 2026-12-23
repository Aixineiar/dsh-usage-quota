/**
 * Docs-only transition from the 2.0.0 local-candidate wording to the
 * published wording. It never publishes, pushes, creates a tag/Release,
 * contacts a registry, or changes package metadata: it only rewrites the
 * status sections of README.md, CHANGELOG.md and docs/DETAIL.md after both
 * distribution channels have actually published 2.0.0.
 *
 * Usage (only after npm and GitHub Release publication are verified):
 *   node scripts/mark-release-published.mjs --confirm-published
 *
 * Without the acknowledgement flag the CLI refuses to edit anything. Running
 * it again on already-published docs is a no-op. The exact release steps are
 * documented in docs/RELEASING.md.
 *
 * @module dsh-usage-quota/scripts/mark-release-published
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	CANDIDATE_MARKER,
	DEPRECATION_MESSAGE,
	LAST_PUBLISHED_ASSET,
	LAST_PUBLISHED_NPM_INTEGRITY,
	LAST_PUBLISHED_NOTICE,
	LAST_PUBLISHED_SPEC,
	LAST_PUBLISHED_TAG_URL,
	LAST_PUBLISHED_TGZ_SHA256,
	PUBLISHED_NOTICE,
	RELEASE_ASSET,
	RELEASE_SPEC,
	RELEASE_TAG,
	RELEASE_TAG_URL,
	RELEASE_VERSION,
	detectReleaseState,
} from './check-release-readiness.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** CLI acknowledgement required before editing the docs. */
export const CONFIRM_FLAG = '--confirm-published';

const CANDIDATE_CHANGELOG_HEADING = '## [2.0.0] - 2026-12-24（本地待发布候选）';
const PUBLISHED_CHANGELOG_HEADING = '## [2.0.0] - 2026-12-24';
const CANDIDATE_CHANGELOG_NOTICE = '> 2.0.0 是本地待发布候选：未提交、未打 tag、未创建 GitHub Release，也未执行 npm publish。上一版 1.1.3 仍是 GitHub Release 与 npm 的最新已发布版本（npm 1.1.2 已弃用）。';
const PUBLISHED_CHANGELOG_NOTICE = `> ${PUBLISHED_NOTICE}。上一版 1.1.3 仍可通过 GitHub Release 与 npm 安装（npm 1.1.2 已弃用）。`;
const CANDIDATE_DETAIL_STATUS = '更多细节（价格文档字段、计价规则、容量与性能上限、开发与测试方式、发布状态：2.0.0 是本地待发布候选；已发布最新版仍是 GitHub Release v1.1.3 与 npm 1.1.3，npm 1.1.2 已弃用）见仓库 [README.md](../README.md)。';
const PUBLISHED_DETAIL_STATUS = `更多细节（价格文档字段、计价规则、容量与性能上限、开发与测试方式、发布状态：${PUBLISHED_NOTICE}；上一版 1.1.3 仍可通过 GitHub Release 与 npm 安装，npm 1.1.2 已弃用）见仓库 [README.md](../README.md)。`;

/** Published-state README status section (replaces the whole candidate section). */
export const PUBLISHED_STATUS_SECTION = [
	'## 发布状态',
	'',
	`- **${PUBLISHED_NOTICE}**：正式 GitHub Release（非 draft / pre-release），tag 为 \`${RELEASE_TAG}\`，发布页为 ${RELEASE_TAG_URL} ；npm 包 \`${RELEASE_SPEC}\` 已发布，\`dist-tags.latest\` 指向 2.0.0（public）。\`package.json\`、\`package-lock.json\`、本文件与 [CHANGELOG.md](CHANGELOG.md) 的版本均为 2.0.0。**GitHub Release ${RELEASE_TAG} 与 npm 2.0.0 均已发布。** 2.0.0 适配 DSH \`^0.4.0-alpha.1\`（最低 \`0.4.0-alpha.1\`）。`,
	`- **上一版 1.1.3 仍可通过 GitHub Release 与 npm 安装（适用于 DSH 0.3.x）**：正式 GitHub Release tag 为 \`v1.1.3\`，发布页为 ${LAST_PUBLISHED_TAG_URL} ；npm 包 \`${LAST_PUBLISHED_SPEC}\` 已发布。**${LAST_PUBLISHED_NOTICE}。** 1.1.3 声明 \`engines.dsh=^0.3.0-rc.1\`，不包含 0.4 适配，会被 DSH 0.4.0-alpha.1 以 \`incompatible-version\` 拒绝。GitHub 上仍保留 \`v1.1.3\` Release（旧 v1.1.2、v1.1.1 Release 已清理，tags 保留）。`,
	`- **两个渠道的 1.1.3 制品逐字节一致**：文件名 \`${LAST_PUBLISHED_ASSET}\`，大小 **362,037 字节**，SHA-256 \`${LAST_PUBLISHED_TGZ_SHA256}\`（GitHub Release 另附同名 \`.sha256\` 附件；npm 上对应 \`dist.integrity\` 为 \`${LAST_PUBLISHED_NPM_INTEGRITY}\`，\`dist.shasum\` 为 \`6e813304d4b41d0aed3b12735c97c8c45a770610\`）。`,
	`- **npm 1.1.2 已弃用**：\`npm deprecate\` 消息为 \`${DEPRECATION_MESSAGE}\`。1.1.2 是旧制品（客户端注册名仍是旧的无 scope 值），不包含 1.1.3 与 2.0.0 的修复；DSH 0.3.x 用户请升级到 1.1.3，DSH 0.4.0-alpha.1 用户请使用 2.0.0，不要再安装或使用 1.1.2。`,
	'- **已发布字节不可变**：npm 上 2.0.0 的 tarball 内嵌文档是发布前的候选状态快照（当时尚未发布），**npm 已发布字节无法更改**；npm 上 1.1.3 的 tarball 与 GitHub Release 资产同字节，其内嵌的 README/CHANGELOG/DETAIL 同样是发布前快照（提交 `7de9f13`）。仓库当前文档（本文件、[CHANGELOG.md](CHANGELOG.md)）与更新后的 GitHub Release 说明才反映发布后的最新状态。',
	'- **已验证与未验证**：发布前已在临时 `DSH_HOME` 与临时 profile 中用安装的 DSH 0.4.0-alpha.1 加载 2.0.0 候选并验证快照、模型清单及价格保存/读取 HTTP 路由；真实浏览器端到端与性能回归未执行。CI（`.github/workflows/ci.yml`）只在 push / PR 上做只读校验，不发布。发布后状态由 `docs/RELEASING.md` 的流程与本地门禁核对。',
].join('\n');

/** Published-state README installation section (replaces the whole candidate section). */
export const PUBLISHED_INSTALL_SECTION = [
	'### 安装',
	'',
	'本仓库是一个 DSH 组合包（bundle），`package.json` 已声明 `dsh.bundle`，自带的 `cordis.patch.yml` 会插入 `usage-quota` 行。',
	'',
	`**从 npm 安装（${RELEASE_VERSION} 已发布）**：在 DSH 侧栏的 **插件（Plugins）** 页点 **添加插件（Add plugin）**，输入包名 \`@aixineiar/dsh-usage-quota\`（或带版本 \`${RELEASE_SPEC}\`），确认后安装。或使用 DSH CLI：`,
	'',
	'```sh',
	`dsh plugin --profile <profile> add ${RELEASE_SPEC}`,
	'```',
	'',
	'npm 的 `latest` 为 2.0.0，适用于 DSH `^0.4.0-alpha.1`。仍在使用 DSH 0.3.x 的用户请安装 `@aixineiar/dsh-usage-quota@1.1.3`（1.1.2 已弃用，不要再安装 1.1.2）。',
	'',
	`**从 GitHub Release v${RELEASE_VERSION} 安装（可选，附 \`.sha256\` 校验）**：`,
	'',
	`1. 打开 [GitHub Release v${RELEASE_VERSION}](${RELEASE_TAG_URL})，下载 \`${RELEASE_ASSET}\` 与 \`${RELEASE_ASSET}.sha256\`。`,
	'2. 校验并解压（得到 `package/` 目录）：',
	'',
	'```sh',
	`sha256sum -c ${RELEASE_ASSET}.sha256`,
	`tar -xzf ${RELEASE_ASSET}`,
	'```',
	'',
	`Windows 可用 \`certutil -hashfile ${RELEASE_ASSET} SHA256\` 对照 \`.sha256\` 文件里的值。`,
	'',
	'3. 在 DSH 侧栏的 **插件（Plugins）** 页点 **添加插件（Add plugin）** 并选中解压出的 `package` 目录，或执行 DSH CLI：',
	'',
	'```sh',
	'dsh plugin --profile <profile> add <解压出的 package 目录>',
	'```',
	'',
	`**从源码安装（开发或固定检出）**：克隆本仓库并检出 \`v${RELEASE_VERSION}\` 标签后，在插件页选择本仓库目录，或执行 DSH CLI：`,
	'',
	'```sh',
	`git clone --branch v${RELEASE_VERSION} https://github.com/Aixineiar/dsh-usage-quota.git`,
	'dsh plugin --profile <profile> add <本仓库路径>',
	'```',
	'',
	'安装与运行插件不需要 `npm install`；`npm ci` 只用于本地开发与门禁（安装 ESLint 及其锁定的开发依赖）。',
	'',
	'> 请使用带 scope 的包名 `@aixineiar/dsh-usage-quota`。npm 上无 scope 的同名 `dsh-usage-quota` 属于其他维护者，不是本项目。当前 npm `latest` 为 2.0.0（适用于 DSH `^0.4.0-alpha.1`）；DSH 0.3.x 用户请使用 1.1.3。npm 上的 1.1.2 已弃用，不要再安装。',
].join('\n');

/**
 * Replace one heading-delimited Markdown section.
 * @param markdown - whole document.
 * @param startHeading - exact heading line starting the section.
 * @param nextHeading - exact heading line starting the following section.
 * @param replacement - new section text including its heading.
 * @returns the updated document.
 */
function replaceSection(markdown, startHeading, nextHeading, replacement) {
	const start = markdown.indexOf(startHeading);
	if (start === -1 || markdown.indexOf(startHeading, start + startHeading.length) !== -1) {
		throw new Error(`expected exactly one "${startHeading}" section`);
	}
	const end = markdown.indexOf(nextHeading, start + startHeading.length);
	if (end === -1 || markdown.indexOf(nextHeading, end + nextHeading.length) !== -1) {
		throw new Error(`expected exactly one "${nextHeading}" heading after "${startHeading}"`);
	}
	return `${markdown.slice(0, start)}${replacement.trimEnd()}\n\n${markdown.slice(end)}`;
}

/**
 * Replace one exact, unique snippet.
 * @param text - document text.
 * @param from - exact snippet to replace.
 * @param to - replacement.
 * @param label - diagnostic label.
 * @returns updated text.
 */
function replaceOnce(text, from, to, label) {
	const at = text.indexOf(from);
	if (at === -1 || text.indexOf(from, at + from.length) !== -1) {
		throw new Error(`expected exactly one ${label}`);
	}
	return `${text.slice(0, at)}${to}${text.slice(at + from.length)}`;
}

/**
 * Build the published-state documents from the candidate-state documents.
 * Pure: performs no I/O. Already-published docs are returned unchanged.
 * @param docs - `{ readme, changelog, detail }` candidate texts.
 * @returns `{ alreadyPublished, readme, changelog, detail }`.
 */
export function buildPublishedDocuments(docs) {
	const state = detectReleaseState(docs.readme, docs.changelog, docs.detail);
	if (state === 'published') {
		return {
			alreadyPublished: true,
			readme: docs.readme,
			changelog: docs.changelog,
			detail: docs.detail,
		};
	}
	if (state !== 'candidate') {
		throw new Error(`documents are not a coherent candidate or published state (got ${state}); fix the state first`);
	}
	let readme = replaceSection(docs.readme, '## 发布状态', '## 界面预览', PUBLISHED_STATUS_SECTION);
	readme = replaceSection(readme, '### 安装', '## 使用方式', PUBLISHED_INSTALL_SECTION);
	let changelog = replaceOnce(docs.changelog, CANDIDATE_CHANGELOG_HEADING, PUBLISHED_CHANGELOG_HEADING, 'candidate CHANGELOG heading');
	changelog = replaceOnce(changelog, CANDIDATE_CHANGELOG_NOTICE, PUBLISHED_CHANGELOG_NOTICE, 'candidate CHANGELOG notice');
	const detail = replaceOnce(docs.detail, CANDIDATE_DETAIL_STATUS, PUBLISHED_DETAIL_STATUS, 'candidate DETAIL status sentence');
	const nextState = detectReleaseState(readme, changelog, detail);
	if (nextState !== 'published') {
		throw new Error(`transition did not produce a coherent published state (got ${nextState})`);
	}
	if (readme.includes(CANDIDATE_MARKER) || changelog.includes(CANDIDATE_MARKER) || detail.includes(CANDIDATE_MARKER)) {
		throw new Error('candidate marker remains after the published transition');
	}
	return { alreadyPublished: false, readme, changelog, detail };
}

/**
 * Apply the published-state transition to the three documentation files under a root.
 * @param root - repository root (defaults to this repository).
 * @returns `{ alreadyPublished, changed }`.
 */
export async function markReleasePublished(root = ROOT) {
	const paths = {
		readme: join(root, 'README.md'),
		changelog: join(root, 'CHANGELOG.md'),
		detail: join(root, 'docs', 'DETAIL.md'),
	};
	const docs = {
		readme: await readFile(paths.readme, 'utf8'),
		changelog: await readFile(paths.changelog, 'utf8'),
		detail: await readFile(paths.detail, 'utf8'),
	};
	const result = buildPublishedDocuments(docs);
	if (result.alreadyPublished) return { alreadyPublished: true, changed: [] };
	await writeFile(paths.readme, result.readme, 'utf8');
	await writeFile(paths.changelog, result.changelog, 'utf8');
	await writeFile(paths.detail, result.detail, 'utf8');
	return { alreadyPublished: false, changed: ['README.md', 'CHANGELOG.md', 'docs/DETAIL.md'] };
}

/** Run the CLI. */
async function main() {
	const args = new Set(process.argv.slice(2));
	if (!args.has(CONFIRM_FLAG)) {
		console.error(`mark-release-published: refusing to edit docs before publication is confirmed; pass ${CONFIRM_FLAG} only after both npm and GitHub Release publication are verified`);
		process.exitCode = 1;
		return;
	}
	try {
		const result = await markReleasePublished();
		console.log(result.alreadyPublished
			? 'mark-release-published: already published; no files changed'
			: `mark-release-published: updated ${result.changed.join(', ')}`);
	} catch (error) {
		console.error(`mark-release-published: ${error instanceof Error ? error.message : String(error)}`);
		process.exitCode = 1;
	}
}

const invokedDirectly = typeof process.argv[1] === 'string' && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) await main();

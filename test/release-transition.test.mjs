/**
 * Release-state transition coverage: the gate must accept exactly two coherent
 * documentation states (local unpublished candidate, or published on GitHub
 * Release and npm), reject mixed trees, and the docs-only transition command
 * must turn a temporary repository copy into the published state whose full
 * release gate passes. Nothing here publishes, pushes, tags or touches a real
 * profile; temporary repositories live under the operating system temp dir.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
	CANDIDATE_MARKER,
	PUBLISHED_NOTICE,
	detectReleaseState,
	runReleaseChecks,
} from '../scripts/check-release-readiness.mjs';
import {
	CONFIRM_FLAG,
	buildPublishedDocuments,
	markReleasePublished,
} from '../scripts/mark-release-published.mjs';

const rootPath = resolve(fileURLToPath(new URL('..', import.meta.url)));
const read = path => readFile(join(rootPath, path), 'utf8');
const current = {
	readme: await read('README.md'),
	changelog: await read('CHANGELOG.md'),
	detail: await read('docs/DETAIL.md'),
};
const currentState = detectReleaseState(current.readme, current.changelog, current.detail);

/**
 * Run one Node CLI and capture its exit result without throwing.
 * @param args - script and arguments.
 * @param cwd - working directory.
 * @returns `{ code, stdout, stderr }`.
 */
function runNode(args, cwd) {
	return new Promise((resolvePromise) => {
		execFile(process.execPath, args, { cwd, encoding: 'utf8', windowsHide: true }, (error, stdout, stderr) => {
			resolvePromise({
				code: error === null ? 0 : (typeof error.code === 'number' ? error.code : 1),
				stdout,
				stderr,
			});
		});
	});
}

/**
 * Copy the repository to a temporary directory without development-only trees.
 * @returns `{ base, root }` paths; caller removes `base`.
 */
async function temporaryRepository() {
	const base = await mkdtemp(join(tmpdir(), 'dsh-usage-quota-release-'));
	const root = join(base, 'repo');
	const skipped = new Set(['.git', 'node_modules', 'tmp', '.code-review', 'test', 'client']);
	await cp(rootPath, root, {
		recursive: true,
		filter: (source) => {
			const rel = relative(rootPath, source);
			if (rel === '') return true;
			return !skipped.has(rel.split(sep)[0]);
		},
	});
	return { base, root };
}

test('release state detection accepts only two coherent states and rejects mixtures', () => {
	assert.ok(currentState === 'candidate' || currentState === 'published', `current docs are ${currentState}`);
	assert.equal(detectReleaseState(CANDIDATE_MARKER, CANDIDATE_MARKER, CANDIDATE_MARKER), 'candidate');
	assert.equal(detectReleaseState(PUBLISHED_NOTICE, PUBLISHED_NOTICE, PUBLISHED_NOTICE), 'published');
	assert.equal(detectReleaseState(CANDIDATE_MARKER, PUBLISHED_NOTICE, CANDIDATE_MARKER), 'inconsistent');
	assert.equal(detectReleaseState(CANDIDATE_MARKER, CANDIDATE_MARKER, `${CANDIDATE_MARKER} ${PUBLISHED_NOTICE}`), 'inconsistent');
	assert.equal(detectReleaseState('', '', ''), 'inconsistent');
});

test('published document builder is pure, one-way and idempotent', () => {
	assert.ok(currentState === 'candidate' || currentState === 'published', `current docs are ${currentState}`);
	if (currentState === 'candidate') {
		const next = buildPublishedDocuments(current);
		assert.equal(next.alreadyPublished, false);
		assert.equal(detectReleaseState(next.readme, next.changelog, next.detail), 'published');
		for (const text of [next.readme, next.changelog, next.detail]) {
			assert.ok(!text.includes(CANDIDATE_MARKER), 'published docs must not retain candidate wording');
		}
		const again = buildPublishedDocuments(next);
		assert.equal(again.alreadyPublished, true);
		assert.equal(again.readme, next.readme);
		assert.equal(again.changelog, next.changelog);
		assert.equal(again.detail, next.detail);
	} else {
		const again = buildPublishedDocuments(current);
		assert.equal(again.alreadyPublished, true);
		assert.equal(again.readme, current.readme);
		assert.equal(again.changelog, current.changelog);
		assert.equal(again.detail, current.detail);
	}
});

test('published document builder refuses inconsistent or structurally unexpected docs', () => {
	const mixedReadme = currentState === 'candidate'
		? current.readme.replace(CANDIDATE_MARKER, PUBLISHED_NOTICE)
		: current.readme.replace(PUBLISHED_NOTICE, CANDIDATE_MARKER);
	assert.throws(
		() => buildPublishedDocuments({ ...current, readme: mixedReadme }),
		/not a coherent candidate or published state/,
	);
	if (currentState === 'candidate') {
		assert.throws(
			() => buildPublishedDocuments({ ...current, readme: current.readme.replace('## 发布状态', '## 发布说明') }),
			/expected exactly one "## 发布状态" section/,
		);
	}
});

test('published transition CLI updates a temporary repo and the full release gate passes', async () => {
	const repo = await temporaryRepository();
	try {
		if (currentState === 'candidate') {
			const refused = await runNode(['scripts/mark-release-published.mjs'], repo.root);
			assert.notEqual(refused.code, 0, 'CLI must refuse without the acknowledgement flag');
			assert.match(refused.stderr, /--confirm-published/);
			assert.ok((await readFile(join(repo.root, 'README.md'), 'utf8')).includes(CANDIDATE_MARKER), 'refused CLI must not change docs');

			const applied = await runNode(['scripts/mark-release-published.mjs', CONFIRM_FLAG], repo.root);
			assert.equal(applied.code, 0, applied.stderr);
			assert.match(applied.stdout, /updated README\.md, CHANGELOG\.md, docs\/DETAIL\.md/);
			const [readme, changelog, detail] = await Promise.all([
				readFile(join(repo.root, 'README.md'), 'utf8'),
				readFile(join(repo.root, 'CHANGELOG.md'), 'utf8'),
				readFile(join(repo.root, 'docs', 'DETAIL.md'), 'utf8'),
			]);
			assert.equal(detectReleaseState(readme, changelog, detail), 'published');
			assert.ok(readme.includes(PUBLISHED_NOTICE));

			const repeated = await runNode(['scripts/mark-release-published.mjs', CONFIRM_FLAG], repo.root);
			assert.equal(repeated.code, 0, repeated.stderr);
			assert.match(repeated.stdout, /already published; no files changed/);
		} else {
			const already = await markReleasePublished(repo.root);
			assert.equal(already.alreadyPublished, true);
			assert.deepEqual(already.changed, []);
		}

		const report = await runReleaseChecks({ root: repo.root });
		const failed = report.checks.filter(check => !check.ok);
		assert.deepEqual(failed, [], `published copy failed release checks: ${failed.map(check => `${check.id} (${check.detail})`).join('; ')}`);
		assert.equal(report.ok, true);
		const stateCheck = report.checks.find(check => check.id === 'release-state-consistent');
		assert.ok(stateCheck?.ok, 'published copy must pass the state check');
		assert.match(stateCheck.detail, /release state: published/);
		assert.ok(report.pack.files.includes('docs/RELEASING.md'));

		const halfUpdated = (await readFile(join(repo.root, 'README.md'), 'utf8')).replace(PUBLISHED_NOTICE, CANDIDATE_MARKER);
		await writeFile(join(repo.root, 'README.md'), halfUpdated, 'utf8');
		const broken = await runReleaseChecks({ root: repo.root, pack: false });
		const brokenState = broken.checks.find(check => check.id === 'release-state-consistent');
		assert.equal(broken.ok, false);
		assert.equal(brokenState?.ok, false);
		assert.match(brokenState.detail, /release state: inconsistent/);
	} finally {
		await rm(repo.base, { recursive: true, force: true });
	}
});

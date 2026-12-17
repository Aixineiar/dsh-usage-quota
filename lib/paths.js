/**
 * Filesystem paths this bundle owns.
 *
 * Every path lives here so a storage module never has to import another one
 * just to learn where its file goes (`archive.js` used to take
 * `storageDirectory` from `prices.js`).
 *
 * @module dsh-usage-quota/paths
 */

import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Directory holding plugin-owned storage files.
 *
 * Mirrors `resolveDshHome()` from `@deepseek-ai/dsh-home-paths`: an explicit
 * `$DSH_HOME` when it holds anything but whitespace, otherwise `~/.dsh`. A
 * blank override must not resolve to the current working directory, and the OS
 * home is never used as a bare root — `<home>/storages` is not a DSH path.
 * @returns an absolute directory path.
 */
export function storageDirectory() {
	const configured = process.env.DSH_HOME;
	const home = typeof configured === 'string' && configured.trim() !== '' ? configured : join(homedir(), '.dsh');
	return join(home, 'storages');
}

/** @returns the absolute price document path. */
export function pricesFile() {
	return join(storageDirectory(), 'usage-quota-prices.json');
}

/** @returns the absolute path of the append-only session archive. */
export function archiveFile() {
	return join(storageDirectory(), 'usage-quota-archive.jsonl');
}

/**
 * The single-document archive this bundle wrote before it switched to an
 * append-only log; its records are imported once and the file is renamed.
 * @returns the absolute legacy path.
 */
export function legacyArchiveFile() {
	return join(storageDirectory(), 'usage-quota-archive.json');
}

/** @returns the absolute path of the recovery watermark. */
export function recoveryWatermarkFile() {
	return join(storageDirectory(), 'usage-quota-recovered.json');
}

/** @returns the projection-cache directory the host writes one file per session into. */
export function projectionCacheDirectory() {
	return join(storageDirectory(), 'session_projcache', 'sessions');
}

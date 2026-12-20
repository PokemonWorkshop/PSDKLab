import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import type { Runtimes } from '../runtimes/layout';
import { missingBinaries } from '../session/verify';
import { downloadFile, moveDir, type Progress } from './download';
import { releaseCacheDir } from './index';
import { ResourceError } from './resource-error';
import { psdkRuby } from './ruby';

const run = promisify(execFile);
const RELEASES =
  'https://github.com/PokemonWorkshop/PokemonSDKBinaries/releases';
const rmOpts = {
  recursive: true,
  force: true,
  maxRetries: 10,
  retryDelay: 200,
} as const;

/** Official archives, each built for one architecture, and their key in version.json. */
const ASSETS: Record<string, { name: string; key: string }> = {
  'win32-x64': { name: 'Windows.7z', key: 'windows' },
  'linux-x64': { name: 'Linux.7z', key: 'linux' },
  'darwin-arm64': { name: 'MacOS.7z', key: 'macos' },
};

/** Archive of the official release for a system. */
export function binariesAsset(
  platform: string = process.platform,
  arch: string = process.arch,
) {
  const asset = ASSETS[`${platform}-${arch}`];
  if (!asset)
    throw new ResourceError(
      'no-asset',
      `No PSDK binaries for ${platform} ${arch}`,
    );
  return asset;
}

export interface BinariesRelease {
  version: string;
  /** SHA-1 published for this system, if any. */
  sha1?: string;
}

/** Latest release, from its version.json */
export async function latestBinaries(
  fetchFn: typeof fetch = fetch,
): Promise<BinariesRelease> {
  const { key } = binariesAsset();
  const res = await fetchFn(`${RELEASES}/latest/download/version.json`, {
    redirect: 'follow',
  });
  if (!res.ok)
    throw new Error(
      `Latest PSDK binaries version not found (HTTP ${res.status})`,
    );
  const json = (await res.json()) as Record<string, string | undefined>;
  if (!json.version) throw new Error('version.json has no "version" field');
  return { version: json.version, sha1: json[key] };
}

export interface InstallOptions extends BinariesRelease {
  rt: Runtimes;
  cacheDir: string; // <userData>/cache
  onProgress?: (p: Progress) => void;
  fetchFn?: typeof fetch;
}

/** Compares with the published checksum. Without one, nothing is checked or claimed. */
async function checkSha1(archive: string, name: string, expected?: string) {
  if (!expected) return;
  const actual = createHash('sha1')
    .update(await readFile(archive))
    .digest('hex');
  if (actual !== expected.toLowerCase())
    throw new ResourceError(
      'checksum-mismatch',
      `${name}: published SHA-1 ${expected}, received ${actual}`,
    );
}

async function extract(
  sevenZip: string,
  archive: string,
  dest: string,
  name: string,
) {
  try {
    await run(sevenZip, ['x', '-y', `-o${dest}`, archive], {
      windowsHide: true,
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (err) {
    // A number is the exit code of 7za, anything else means it did not run.
    if (typeof (err as { code?: unknown }).code !== 'number') throw err;
    throw new ResourceError('unreadable', `${name}: ${(err as Error).message}`);
  }
}

/**
 * Makes sure cache/binaries/<version> holds the extracted PSDK binaries and
 * returns that folder. Done once per version; a `.complete` marker is written
 * last, so an interrupted download is redone instead of half-used. A refused
 * archive is deleted, so trying again starts from a new download.
 */
export async function installBinaries(opts: InstallOptions): Promise<string> {
  const dir = releaseCacheDir(opts.cacheDir, 'binaries', opts.version);
  const complete = existsSync(join(dir, '.complete'));
  if (complete && missingBinaries(dir).length === 0) return dir;

  const asset = binariesAsset().name;
  const name = `PSDK binaries ${opts.version} (${asset})`;
  const archive = `${dir}.7z`;
  const tmp = `${dir}.tmp`;
  await mkdir(join(dir, '..'), { recursive: true });
  await Promise.all([rm(dir, rmOpts), rm(tmp, rmOpts)]);
  try {
    const url = `${RELEASES}/download/${opts.version}/${asset}`;
    await downloadFile(url, archive, opts.onProgress, opts.fetchFn);
    await checkSha1(archive, name, opts.sha1);
    await extract(opts.rt.sevenZip, archive, tmp, name);
    const missing = missingBinaries(tmp).map((f) => relative(tmp, f));
    if (missing.length > 0)
      throw new ResourceError(
        'incomplete',
        `${name}, missing:\n${missing.join('\n')}`,
      );
    if (process.platform !== 'win32') await chmod(psdkRuby(tmp).bin, 0o755);
    await moveDir(tmp, dir);
    await writeFile(join(dir, '.complete'), opts.version);
    return dir;
  } finally {
    await Promise.all([rm(archive, rmOpts), rm(tmp, rmOpts)]);
  }
}

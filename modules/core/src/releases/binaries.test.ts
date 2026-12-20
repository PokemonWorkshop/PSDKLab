import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { path7za } from '7zip-bin';
import { describe, expect, it } from 'vitest';
import type { Runtimes } from '../runtimes/layout';
import { requiredFiles } from '../session/verify';
import { binariesAsset, installBinaries, latestBinaries } from './binaries';

const rt = { sevenZip: path7za } as Runtimes;
const newDir = () => mkdtempSync(join(tmpdir(), 'psdk lab é '));

/** A real .7z with the files PSDK needs (empty), minus those matching `without`. */
function archive(without?: RegExp): Buffer {
  const root = newDir();
  const files = requiredFiles(join(root, 'game'), join(root, 'bin'));
  for (const f of files.filter((f) => f.startsWith(join(root, 'bin')))) {
    mkdirSync(dirname(f), { recursive: true });
    if (!without?.test(f)) writeFileSync(f, '');
  }
  execFileSync(path7za, ['a', '../asset.7z', '.'], { cwd: join(root, 'bin') });
  return readFileSync(join(root, 'asset.7z'));
}

const sha1 = (b: Buffer) => createHash('sha1').update(b).digest('hex');
const serve = (body: Buffer | null) =>
  (async () =>
    body
      ? new Response(new Uint8Array(body))
      : new Response('', { status: 404 })) as typeof fetch;

const install = (cacheDir: string, body: Buffer | null, sum?: string) =>
  installBinaries({ rt, cacheDir, version: '9.9.9', sha1: sum, fetchFn: serve(body) });

describe('PSDK binaries', () => {
  const valid = archive();
  const corrupted = Buffer.from('not an archive');
  const cases = [
    ['checksum-mismatch', valid, sha1(corrupted)],
    ['unreadable', corrupted, sha1(corrupted)],
    ['incomplete', archive(/LiteRGSS/), undefined],
    ['no-asset', null, undefined],
  ] as const;

  for (const [problem, body, sum] of cases)
    it(`refuses a resource: ${problem}, then recovers`, async () => {
      const cache = newDir();
      const other = join(cache, 'binaries', '1.0.0');
      mkdirSync(other, { recursive: true });
      const failure = install(cache, body, sum);
      await expect(failure).rejects.toMatchObject({ problem });
      await expect(failure).rejects.toThrow(`[binaries/${problem}]`);
      await expect(failure).rejects.toThrow('9.9.9');
      // Nothing usable or half-used is left, the other version is untouched.
      expect(readdirSync(join(cache, 'binaries'))).toEqual(['1.0.0']);

      const dir = await install(cache, valid, sha1(valid));
      expect(existsSync(join(dir, '.complete'))).toBe(true);
    });

  it('downloads again binaries that lost a file since', async () => {
    const cache = newDir();
    const dir = await install(cache, valid);
    const lost = requiredFiles('game', dir).at(-1)!;
    rmSync(lost);
    await install(cache, valid);
    expect(existsSync(lost)).toBe(true);
  });

  it('reads the checksum published for this system, if any', async () => {
    const { key } = binariesAsset();
    const json = (o: object) => serve(Buffer.from(JSON.stringify(o)));
    expect(await latestBinaries(json({ version: '1', [key]: 'abc' }))).toEqual({ version: '1', sha1: 'abc' });
    expect((await latestBinaries(json({ version: '1' }))).sha1).toBeUndefined();
  });

  it('has no archive for an architecture that is not published', () => {
    expect(binariesAsset('win32', 'x64').name).toBe('Windows.7z');
    expect(() => binariesAsset('linux', 'arm64')).toThrow('[binaries/no-asset]');
    expect(() => binariesAsset('darwin', 'x64')).toThrow('[binaries/no-asset]');
  });
});

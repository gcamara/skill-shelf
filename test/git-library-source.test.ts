import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { GitLibrarySource, LocalLibrarySource } from '../src/library/git-library-source.ts';
import { FakeGitRunner } from './fakes/fake-git-runner.ts';

const LIBRARY_URL = 'https://example.test/library.git';
const expectedKey = createHash('sha256').update(LIBRARY_URL).digest('hex').slice(0, 16);

describe('GitLibrarySource', () => {
  let cache: string;
  beforeEach(() => {
    cache = mkdtempSync(join(tmpdir(), 'shelf-'));
  });
  afterEach(() => rmSync(cache, { recursive: true, force: true }));

  it('shallow-clones into a hashed folder when the cache is empty, with autocrlf off', async () => {
    const git = new FakeGitRunner('c0ffee');
    const checkout = await new GitLibrarySource(git, cache).fetch(LIBRARY_URL, 'main');
    const folder = join(cache, expectedKey);
    assert.equal(checkout.path, folder);
    assert.equal(checkout.commit, 'c0ffee');
    assert.deepEqual(git.calls[0]?.args, ['clone', '--depth', '1', '--branch', 'main', '-c', 'core.autocrlf=false', LIBRARY_URL, folder]);
    assert.equal(git.calls.some((call) => call.args[0] === 'fetch'), false);
  });

  it('fetches and force-checks-out FETCH_HEAD when the cache exists, keeping autocrlf off', async () => {
    mkdirSync(join(cache, expectedKey, '.git'), { recursive: true });
    const git = new FakeGitRunner();
    await new GitLibrarySource(git, cache).fetch(LIBRARY_URL, 'v2');
    const lines = git.argLines();
    assert.ok(lines.includes('config core.autocrlf false'));
    assert.ok(lines.includes('fetch --depth 1 origin v2'));
    assert.ok(lines.includes('checkout --force FETCH_HEAD'));
    assert.equal(lines.some((line) => line.startsWith('clone')), false);
  });

  it('uses a different folder for a different url', async () => {
    const source = new GitLibrarySource(new FakeGitRunner(), cache);
    const first = await source.fetch(LIBRARY_URL, 'main');
    const second = await source.fetch('https://example.test/other.git', 'main');
    assert.notEqual(first.path, second.path);
  });
});

describe('LocalLibrarySource', () => {
  it('returns the folder as-is with the recorded commit', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'shelf-'));
    const checkout = await new LocalLibrarySource(new FakeGitRunner('beef')).fetch(folder, 'main');
    rmSync(folder, { recursive: true, force: true });
    assert.deepEqual(checkout, { path: folder, commit: 'beef' });
  });

  it('answers "local" when the folder is not a repository', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'shelf-'));
    const failing = {
      run: (): string => {
        throw new Error('not a repository');
      },
    };
    const checkout = await new LocalLibrarySource(failing).fetch(folder, 'main');
    rmSync(folder, { recursive: true, force: true });
    assert.equal(checkout.commit, 'local');
  });

  it('rejects a path that is not a directory, naming the value', async () => {
    const source = new LocalLibrarySource(new FakeGitRunner());
    await assert.rejects(() => source.fetch('/no/such/shelf-folder', 'main'), /\/no\/such\/shelf-folder/);
  });
});

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { LibraryCheckout, LibrarySource } from '../contracts.ts';
import type { GitRunner } from './git-runner.ts';

/**
 * Keeps a shallow clone per Library URL in the cache and refreshes it on each fetch.
 *
 * @example await new GitLibrarySource(new ProcessGitRunner(), '/home/ana/.skill-shelf/cache').fetch(url, 'main')
 */
export class GitLibrarySource implements LibrarySource {
  private readonly git: GitRunner;
  private readonly cacheDirectory: string;

  constructor(git: GitRunner, cacheDirectory: string) {
    this.git = git;
    this.cacheDirectory = cacheDirectory;
  }

  async fetch(url: string, ref: string): Promise<LibraryCheckout> {
    const folder = join(this.cacheDirectory, cacheKey(url));
    if (existsSync(join(folder, '.git'))) this.refresh(folder, ref);
    else this.clone(url, ref, folder);
    return { path: folder, commit: this.git.run(['rev-parse', 'HEAD'], folder) };
  }

  private clone(url: string, ref: string, folder: string): void {
    mkdirSync(this.cacheDirectory, { recursive: true });
    this.git.run(['clone', '--depth', '1', '--branch', ref, '-c', 'core.autocrlf=false', url, folder]);
  }

  // autocrlf is pinned in the cache so every machine computes the same Revision.
  private refresh(folder: string, ref: string): void {
    this.git.run(['config', 'core.autocrlf', 'false'], folder);
    this.git.run(['fetch', '--depth', '1', 'origin', ref], folder);
    this.git.run(['checkout', '--force', 'FETCH_HEAD'], folder);
  }
}

/** First 16 hex characters of sha256(url): stable, filesystem-safe cache folder name. */
function cacheKey(url: string): string {
  return createHash('sha256').update(url).digest('hex').slice(0, 16);
}

/**
 * Uses a local folder as the Library as-is (for `--library <path>` and tests).
 *
 * @example await new LocalLibrarySource(new ProcessGitRunner()).fetch('/work/my-library', 'main')
 */
export class LocalLibrarySource implements LibrarySource {
  private readonly git: GitRunner;

  constructor(git: GitRunner) {
    this.git = git;
  }

  async fetch(url: string, _ref: string): Promise<LibraryCheckout> {
    if (!existsSync(url) || !statSync(url).isDirectory()) {
      throw new Error(`Library path "${url}" is not a directory; expected an existing folder that contains skills/.`);
    }
    return { path: url, commit: this.commitOrLocal(url) };
  }

  private commitOrLocal(folder: string): string {
    try {
      return this.git.run(['rev-parse', 'HEAD'], folder);
    } catch {
      return 'local';
    }
  }
}

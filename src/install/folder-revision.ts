import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * The Revision of a Skill folder: a SHA-256 over every file's POSIX-relative
 * path and bytes, files in sorted order. Identical folders give identical
 * revisions on every OS, provided nothing rewrote line endings on the way.
 *
 * @example folderRevision('/cache/lib/skills/core/open-pull-request') // 'f3a9…'
 */
export function folderRevision(folder: string): string {
  const hash = createHash('sha256');
  for (const posixPath of listPosixPaths(folder)) {
    hash.update(posixPath);
    hash.update('\0');
    hash.update(readFileSync(join(folder, posixPath)));
    hash.update('\0');
  }
  return hash.digest('hex');
}

// Sorted as POSIX strings: sorting OS paths would order "a-b/x" and "a/x"
// differently on Windows, and the revision must not depend on the OS.
function listPosixPaths(folder: string): string[] {
  const entries = readdirSync(folder, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort();
}

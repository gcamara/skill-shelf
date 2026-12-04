import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface CodeownersLine {
  /** The path pattern exactly as written, e.g. `/skills/core/review-a-diff/`. */
  pattern: string;
  /** Owner handles after the pattern, e.g. `@ana`, `@org/team`. */
  owners: string[];
}

/**
 * Reads `.github/CODEOWNERS` as lines of pattern and owners, in file order.
 * Comments and blank lines are dropped; a missing file gives no lines.
 *
 * @example readCodeownersLines('/cache/abc')[0] // { pattern: '/skills/core/', owners: ['@ana'] }
 */
export function readCodeownersLines(libraryRoot: string): CodeownersLine[] {
  const file = join(libraryRoot, '.github', 'CODEOWNERS');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map(parseCodeownersLine);
}

function parseCodeownersLine(line: string): CodeownersLine {
  const [pattern = '', ...rest] = line.split(/\s+/);
  // A trailing `# note` is a comment in CODEOWNERS, not an owner.
  const owners = rest.slice(0, rest.indexOf('#') === -1 ? rest.length : rest.indexOf('#'));
  return { pattern, owners };
}

/**
 * True when the pattern names exactly this folder, with or without a leading
 * or trailing slash. Wildcards never count: they name Reviewers, not an Owner.
 *
 * @example namesFolder('/skills/core/x/', 'skills/core/x') // true
 */
export function namesFolder(pattern: string, folderRelativePath: string): boolean {
  return pattern.replace(/^\//, '').replace(/\/$/, '') === folderRelativePath;
}

/**
 * The Owners of one Skill: the handles on the last CODEOWNERS line that names
 * exactly its folder. Tier-wide and Area-wide lines name Reviewers, not Owners.
 *
 * @example ownersOf('/cache/abc', 'skills/core/review-a-diff') // ['@ana']
 */
export function ownersOf(libraryRoot: string, skillRelativePath: string): string[] {
  const named = readCodeownersLines(libraryRoot).filter((line) => namesFolder(line.pattern, skillRelativePath));
  return named.at(-1)?.owners ?? [];
}

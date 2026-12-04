import { namesFolder } from '../../../src/library/item-owners.ts';

function firstToken(line: string): string {
  return line.trim().split(/\s+/)[0] ?? '';
}

function isCommentOrBlank(line: string): boolean {
  const trimmed = line.trim();
  return trimmed === '' || trimmed.startsWith('#');
}

function namesThisFolder(line: string, folder: string): boolean {
  return !isCommentOrBlank(line) && namesFolder(firstToken(line), folder);
}

/**
 * Points the CODEOWNERS line of a folder at its new path, keeping the Owners
 * and the line's own slash style. A file with no such line is returned as is:
 * the Check on the pull request reports the missing Owner.
 *
 * @example moveCodeownersLine('/skills/core/tdd/ @ana\n', 'skills/core/tdd', 'skills/always-on/tdd') // '/skills/always-on/tdd/ @ana\n'
 */
export function moveCodeownersLine(text: string, from: string, to: string): string {
  return text
    .split('\n')
    .map((line) => (namesThisFolder(line, from) ? line.replace(firstToken(line), restyled(firstToken(line), to)) : line))
    .join('\n');
}

function restyled(oldPattern: string, newFolder: string): string {
  const lead = oldPattern.startsWith('/') ? '/' : '';
  const trail = oldPattern.endsWith('/') ? '/' : '';
  return `${lead}${newFolder}${trail}`;
}

/**
 * Drops the CODEOWNERS line of a folder.
 *
 * @example removeCodeownersLine('/skills/core/tdd/ @ana\n/skills/core/x/ @bo\n', 'skills/core/tdd') // '/skills/core/x/ @bo\n'
 */
export function removeCodeownersLine(text: string, folder: string): string {
  return text
    .split('\n')
    .filter((line) => !namesThisFolder(line, folder))
    .join('\n');
}

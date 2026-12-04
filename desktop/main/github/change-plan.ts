import type { CatalogSkill } from '../../../src/contracts.ts';
import type { ProposedChange } from '../../shared/desktop-bridge.ts';
import { moveCodeownersLine, removeCodeownersLine } from './codeowners-edit.ts';
import { addRevocation } from './shelf-yml-edit.ts';

export const CODEOWNERS_PATH = '.github/CODEOWNERS';
export const SHELF_YML_PATH = 'shelf.yml';

export interface TreeEntry {
  path: string;
  mode: string;
  type: string;
  sha: string;
}

/** One entry of a Git Data tree request: new content, a moved blob, or a deletion (`sha: null`). */
export type TreeChange = { path: string; mode: string; content: string } | { path: string; mode: string; sha: string | null };

/** What the repository holds that a change needs to read. */
export interface RepositoryFiles {
  entries: TreeEntry[];
  codeowners: string | null;
  shelfYml: string | null;
}

export interface ChangePlan {
  /** The Skill the change is about. */
  itemName: string;
  branch: string;
  title: string;
  body: string;
  commitMessage: string;
  tree: TreeChange[];
}

const FILE_MODE = '100644';

/**
 * Turns one proposed change into the single commit that makes it: the tree
 * entries to write, the branch name and the pull request text. Pure; the
 * gateway only supplies what the repository holds.
 *
 * @example planChange({ kind: 'retire', name: 'tdd' }, skill, files, new Date()).tree // [{ path: 'skills/core/tdd/SKILL.md', mode: '100644', sha: null }, ...]
 */
export function planChange(change: ProposedChange, skill: CatalogSkill, files: RepositoryFiles, now: Date): ChangePlan {
  const tree = treeFor(change, skill, files);
  const verb = describeChange(change);
  const stamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return {
    itemName: change.name,
    branch: `skill-shelf/${change.kind}-${change.name}-${stamp}`,
    title: `${verb} ${change.name}`,
    body: `${verb} \`${change.name}\`${change.kind === 'revoke' ? `\n\nReason: ${change.reason}` : ''}\n\nProposed from the skill-shelf desktop app.`,
    commitMessage: `${verb} ${change.name}`,
    tree,
  };
}

function describeChange(change: ProposedChange): string {
  const verbs: Record<ProposedChange['kind'], string> = { edit: 'Edit', promote: 'Promote', demote: 'Demote', retire: 'Retire', revoke: 'Revoke' };
  return verbs[change.kind];
}

function treeFor(change: ProposedChange, skill: CatalogSkill, files: RepositoryFiles): TreeChange[] {
  if (change.kind === 'edit') return [{ path: `${skill.relativePath}/SKILL.md`, mode: FILE_MODE, content: change.skillMarkdown }];
  if (change.kind === 'revoke') return [{ path: SHELF_YML_PATH, mode: FILE_MODE, content: addRevocation(files.shelfYml, { name: change.name, reason: change.reason }) }];
  if (change.kind === 'retire') return [...deleteFolder(files, skill.relativePath), ...codeownersChange(files, removeCodeownersLine(files.codeowners ?? '', skill.relativePath))];
  const destination = destinationFolder(change, skill);
  const moved = moveFolder(files, skill.relativePath, destination);
  return [...moved, ...codeownersChange(files, moveCodeownersLine(files.codeowners ?? '', skill.relativePath, destination))];
}

function codeownersChange(files: RepositoryFiles, text: string): TreeChange[] {
  if (files.codeowners === null || text === files.codeowners) return [];
  return [{ path: CODEOWNERS_PATH, mode: FILE_MODE, content: text }];
}

/** One Tier up for a promotion, one down for a demotion; the Name never changes. */
export function destinationFolder(change: ProposedChange, skill: CatalogSkill): string {
  if (change.kind === 'promote') return skill.tier === 'domain' ? `skills/core/${skill.name}` : `skills/always-on/${skill.name}`;
  if (change.kind !== 'demote') throw new Error(`Only promote and demote move a folder; found "${change.kind}".`);
  if (skill.tier === 'always-on') return `skills/core/${skill.name}`;
  if (change.area === null) throw new Error(`Cannot demote "${skill.name}" to Domain without an Area; expected a folder name such as "web".`);
  return `skills/domain/${change.area}/${skill.name}`;
}

function filesUnder(files: RepositoryFiles, folder: string): TreeEntry[] {
  const found = files.entries.filter((entry) => entry.type === 'blob' && entry.path.startsWith(`${folder}/`));
  if (found.length === 0) throw new Error(`No files found under "${folder}" in the Library at the base commit; expected the Skill folder.`);
  return found;
}

function deleteFolder(files: RepositoryFiles, folder: string): TreeChange[] {
  return filesUnder(files, folder).map((entry) => ({ path: entry.path, mode: entry.mode, sha: null }));
}

function moveFolder(files: RepositoryFiles, from: string, to: string): TreeChange[] {
  const entries = filesUnder(files, from);
  const added = entries.map((entry) => ({ path: `${to}${entry.path.slice(from.length)}`, mode: entry.mode, sha: entry.sha }));
  return [...added, ...deleteFolder(files, from)];
}

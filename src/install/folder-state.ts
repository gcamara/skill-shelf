import { existsSync } from 'node:fs';
import type { FolderState, Installation } from '../contracts.ts';
import { folderRevision } from './folder-revision.ts';

/**
 * What is on disk at a Skill folder, judged against its lockfile entry.
 *
 * @example folderStateOf('/home/ana/.codex/skills/tdd', installation) // 'unchanged'
 */
export function folderStateOf(skillFolder: string, installation: Installation | null): FolderState {
  if (!existsSync(skillFolder)) return 'missing';
  if (installation === null) return 'foreign';
  return folderRevision(skillFolder) === installation.revision ? 'unchanged' : 'edited';
}

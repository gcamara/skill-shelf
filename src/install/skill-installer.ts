import { cpSync, mkdirSync, renameSync, rmSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { AgentTarget, CatalogSkill, Clock, Installation, Scope } from '../contracts.ts';
import { isValidSkillName, SKILL_NAME_PATTERN } from '../library/skill-name.ts';

export interface InstallRequest {
  skill: CatalogSkill;
  target: AgentTarget;
  scope: Scope;
  projectRoot: string;
  library: string;
  commit: string;
  now: Clock;
}

/**
 * Copies a Skill folder into a Tool's skills directory and returns the lockfile
 * record. Callers check FolderState first; this never decides whether replacing
 * is allowed.
 *
 * @example const installation = installSkill({ skill, target, scope: 'user', projectRoot, library, commit, now: () => new Date() })
 */
export function installSkill(request: InstallRequest): Installation {
  const { skill, target, scope, projectRoot } = request;
  // Last line of defence: the Name becomes a folder name, so it must never be a path.
  if (!isValidSkillName(skill.name)) {
    throw new Error(`Refusing to install skill "${skill.name}": expected a name matching ${SKILL_NAME_PATTERN.source}.`);
  }
  const directory = target.skillsDirectory(scope, projectRoot);
  mkdirSync(directory, { recursive: true });
  copyReplacing(skill.absolutePath, join(directory, skill.name));
  return toInstallation(request);
}

// Copy beside the destination first so a failed copy leaves the old folder intact.
function copyReplacing(source: string, destination: string): void {
  const staging = `${destination}.shelf-tmp-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  try {
    cpSync(source, staging, { recursive: true });
    if (existsSync(destination)) rmSync(destination, { recursive: true, force: true });
    renameSync(staging, destination);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
}

function toInstallation(request: InstallRequest): Installation {
  const { skill, target } = request;
  return {
    name: skill.name,
    tool: target.tool,
    library: request.library,
    commit: request.commit,
    revision: skill.revision,
    tier: skill.tier,
    area: skill.area,
    installedAt: request.now().toISOString(),
  };
}

/**
 * Deletes one installed Skill folder; refuses names that could leave the skills directory.
 *
 * @example removeInstalledSkill(target, 'user', projectRoot, 'open-pull-request')
 */
export function removeInstalledSkill(target: AgentTarget, scope: Scope, projectRoot: string, name: string): void {
  if (name === '' || /[\\/]/.test(name) || name.includes('..')) {
    throw new Error(`Refusing to remove skill folder "${name}": expected a bare folder name without path separators or "..".`);
  }
  rmSync(join(target.skillsDirectory(scope, projectRoot), name), { recursive: true, force: true });
}

/**
 * Moves an installed Skill folder aside, to `<backupRoot>/<name>-<UTC timestamp>/`, and
 * returns the new path. Used before a Revocation removes a Local Edit, so the person's
 * changes are not lost with the harmful Skill.
 *
 * @example backupInstalledSkill('/home/ana/.claude/skills/leaky', '/home/ana/.skill-shelf/backup', () => new Date()) // '.../leaky-20260102T030405Z'
 */
export function backupInstalledSkill(folder: string, backupRoot: string, now: Clock): string {
  const stamp = now().toISOString().replace(/\.\d+Z$/, 'Z').replace(/[-:]/g, '');
  const destination = join(backupRoot, `${basename(folder)}-${stamp}`);
  mkdirSync(backupRoot, { recursive: true });
  moveFolder(folder, destination);
  return destination;
}

// rename fails across drives (EXDEV), so fall back to copy then delete.
function moveFolder(source: string, destination: string): void {
  try {
    renameSync(source, destination);
  } catch {
    cpSync(source, destination, { recursive: true });
    rmSync(source, { recursive: true, force: true });
  }
}

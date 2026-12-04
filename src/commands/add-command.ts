import { relative, sep } from 'node:path';
import type { AgentTarget, CatalogSkill, InstallLock, Installation } from '../contracts.ts';
import { findInstallation, readInstallLock, withInstallation, writeInstallLock } from '../install/install-lock.ts';
import { folderStateOf } from '../install/folder-state.ts';
import { installSkill } from '../install/skill-installer.ts';
import { lockFileOf, openLibrary, skillFolderOf } from './command-context.ts';
import type { CommandContext } from './command-context.ts';

/**
 * Installs one Skill into every selected Tool. Refuses, changing nothing, when
 * any target holds a Foreign Skill or a Local Edit of that name.
 *
 * @example const code = await addCommand(context, ['tdd'])
 */
export async function addCommand(context: CommandContext, args: string[]): Promise<number> {
  const name = args[0];
  if (name === undefined) {
    context.print('skill-shelf: add needs a skill name, e.g. "skill-shelf add tdd".');
    return 1;
  }
  const { skills, commit, settings } = await openLibrary(context);
  const revoked = settings.revoked.find((item) => item.name === name);
  if (revoked) {
    context.print(`skill-shelf: "${name}" was revoked by the Library and cannot be installed: ${revoked.reason}`);
    return 1;
  }
  const skill = skills.find((candidate) => candidate.name === name);
  if (!skill) {
    context.print(unknownSkillMessage(name, skills));
    return 1;
  }
  if (skill.tier === 'always-on') {
    context.print(`skill-shelf: "${name}" is Always-on, so the Mandatory Set delivers it to every Tool through "skill-shelf sync"; "add" does not install it.`);
    return 1;
  }
  const lockFile = lockFileOf(context);
  const lock = readInstallLock(lockFile);
  if (refuseBlockedTargets(context, lock, skill)) return 1;
  writeInstallLock(lockFile, installEverywhere(context, lock, skill, commit));
  if (context.scope === 'project') context.print(projectScopeHint(context, skill.name));
  return 0;
}

// Committed copies would have their line endings rewritten by git on other
// machines and show up there as Local Edits, so only the lockfile is shared.
function projectScopeHint(context: CommandContext, name: string): string {
  const folders = context.targets.map((target) => relative(context.projectRoot, skillFolderOf(context, target, name)).split(sep).join('/') + '/');
  return `commit .skill-shelf.lock.json and add to .gitignore: ${folders.join(', ')}`;
}

function unknownSkillMessage(name: string, skills: CatalogSkill[]): string {
  const close = skills.filter((skill) => skill.name.includes(name) || name.includes(skill.name)).map((skill) => skill.name);
  const hint = close.length > 0 ? `close matches: ${close.join(', ')}` : `the Library has ${skills.length} skills; run "skill-shelf list"`;
  return `skill-shelf: no skill named "${name}" in the Library (${hint}).`;
}

function refuseBlockedTargets(context: CommandContext, lock: InstallLock, skill: CatalogSkill): boolean {
  let blocked = false;
  for (const target of context.targets) {
    const reason = blockReason(context, lock, target, skill.name);
    if (reason === null) continue;
    context.print(`skill-shelf: ${reason} (${target.label}); nothing was changed.`);
    blocked = true;
  }
  return blocked;
}

function blockReason(context: CommandContext, lock: InstallLock, target: AgentTarget, name: string): string | null {
  const installation = findInstallation(lock, name, target.tool);
  const state = folderStateOf(skillFolderOf(context, target, name), installation);
  if (state === 'foreign') return `a skill named "${name}" not installed by skill-shelf already exists`;
  if (state === 'edited') return `"${name}" was edited locally (Local Edit); skill-shelf will not overwrite it`;
  return null;
}

function installEverywhere(context: CommandContext, lock: InstallLock, skill: CatalogSkill, commit: string): InstallLock {
  let updated = lock;
  for (const target of context.targets) {
    const installation = installOne(context, target, skill, commit);
    context.print(`installed ${skill.name} (${target.label})`);
    updated = withInstallation(updated, installation);
  }
  return updated;
}

function installOne(context: CommandContext, target: AgentTarget, skill: CatalogSkill, commit: string): Installation {
  return installSkill({
    skill,
    target,
    scope: context.scope,
    projectRoot: context.projectRoot,
    library: context.libraryUrl,
    commit,
    now: context.now,
  });
}

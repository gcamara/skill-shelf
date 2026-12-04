import type { InstallLock, Installation } from '../contracts.ts';
import { readInstallLock, withoutInstallation, writeInstallLock } from '../install/install-lock.ts';
import { removeInstalledSkill } from '../install/skill-installer.ts';
import { lockFileOf, targetForTool } from './command-context.ts';
import type { CommandContext } from './command-context.ts';

/**
 * Deletes the Installations of one Skill that the lockfile lists; a folder
 * the lockfile does not list is never touched.
 *
 * @example const code = await removeCommand(context, ['tdd'])
 */
export async function removeCommand(context: CommandContext, args: string[]): Promise<number> {
  const name = args[0];
  if (name === undefined) {
    context.print('skill-shelf: remove needs a skill name, e.g. "skill-shelf remove tdd".');
    return 1;
  }
  const lockFile = lockFileOf(context);
  const lock = readInstallLock(lockFile);
  const owned = lock.installations.filter((entry) => entry.name === name && targetForTool(context, entry.tool));
  if (owned.length === 0) {
    context.print(`skill-shelf: "${name}" is not in the lockfile ${lockFile}, so skill-shelf did not install it; nothing was deleted.`);
    return 1;
  }
  writeInstallLock(lockFile, removeAll(context, lock, owned));
  return 0;
}

function removeAll(context: CommandContext, lock: InstallLock, owned: Installation[]): InstallLock {
  let updated = lock;
  for (const entry of owned) {
    const target = targetForTool(context, entry.tool);
    if (!target) continue;
    removeInstalledSkill(target, context.scope, context.projectRoot, entry.name);
    context.print(`removed ${entry.name} (${target.label})`);
    updated = withoutInstallation(updated, entry.name, entry.tool);
  }
  return updated;
}

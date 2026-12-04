import type { CatalogSkill, InstallLock, Installation, SyncAction } from '../contracts.ts';
import { readInstallLock, withInstallation, writeInstallLock } from '../install/install-lock.ts';
import { installSkill } from '../install/skill-installer.ts';
import { describeAction, lockFileOf, openLibrary, planForMachine, targetForTool } from './command-context.ts';
import type { CommandContext } from './command-context.ts';

/**
 * Brings the machine in line with the Library. With `--dry-run` in args it
 * prints the plan and changes nothing.
 *
 * @example const code = await syncCommand(context, ['--dry-run'])
 */
export async function syncCommand(context: CommandContext, args: string[]): Promise<number> {
  const { skills, commit } = await openLibrary(context);
  const lockFile = readInstallLock(lockFileOf(context));
  const plan = planForMachine(context, skills, lockFile);
  for (const action of plan) context.print(describeAction(action));
  if (!args.includes('--dry-run')) writeInstallLock(lockFileOf(context), applyPlan(context, lockFile, plan, commit));
  context.print(summaryLine(plan, args.includes('--dry-run')));
  return 0;
}

function applyPlan(context: CommandContext, lock: InstallLock, plan: SyncAction[], commit: string): InstallLock {
  let updated = lock;
  for (const action of plan) {
    if (action.kind === 'install' || action.kind === 'update') updated = withInstallation(updated, reinstall(context, action.tool, action.skill, commit));
    if (action.kind === 'retier') updated = withInstallation(updated, retiered(lock, action));
  }
  return updated;
}

function reinstall(context: CommandContext, tool: SyncAction['tool'], skill: CatalogSkill, commit: string): Installation {
  const target = targetForTool(context, tool);
  if (!target) throw new Error(`No target for tool "${tool}"; expected one of the selected tools.`);
  return installSkill({ skill, target, scope: context.scope, projectRoot: context.projectRoot, library: context.libraryUrl, commit, now: context.now });
}

// Only tier and area move: the files are identical, so revision and commit stay as recorded.
function retiered(lock: InstallLock, action: Extract<SyncAction, { kind: 'retier' }>): Installation {
  const current = lock.installations.find((entry) => entry.name === action.name && entry.tool === action.tool);
  if (!current) throw new Error(`Cannot retier "${action.name}" (${action.tool}): it is not in the lockfile.`);
  return { ...current, tier: action.skill.tier, area: action.skill.area };
}

function summaryLine(plan: SyncAction[], dryRun: boolean): string {
  const changing = plan.filter((action) => ['install', 'update', 'retier'].includes(action.kind)).length;
  if (dryRun) return `dry run: ${changing} change(s) would be made, ${plan.length - changing} other note(s); nothing was changed.`;
  return `synced: ${changing} change(s) made, ${plan.length - changing} other note(s).`;
}

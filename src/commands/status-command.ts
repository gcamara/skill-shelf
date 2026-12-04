import type { Installation } from '../contracts.ts';
import { readInstallLock } from '../install/install-lock.ts';
import { readMandatoryState } from '../mandatory/mandatory-state.ts';
import { backupRootOf, describeAction, lockFileOf, openLibrary, planForMachine, shelfHomeOf } from './command-context.ts';
import type { CommandContext } from './command-context.ts';

const SHORT_REVISION_LENGTH = 8;

/**
 * Shows what is installed and what `sync` would do; never changes anything.
 *
 * @example await statusCommand(context, [])
 */
export async function statusCommand(context: CommandContext, _args: string[]): Promise<number> {
  const { skills, settings } = await openLibrary(context);
  const lock = readInstallLock(lockFileOf(context));
  context.print(`Installed (${lock.installations.length}):`);
  for (const installation of lock.installations) context.print(`  ${installationLine(installation)}`);
  printMandatorySet(context);
  const plan = planForMachine(context, skills, lock, settings.revoked.map((item) => item.name));
  context.print(plan.length === 0 ? 'Sync would change nothing.' : 'Sync would:');
  for (const action of plan) context.print(`  ${describeAction(action, backupRootOf(context))}`);
  return 0;
}

function installationLine(installation: Installation): string {
  const revision = installation.revision.slice(0, SHORT_REVISION_LENGTH);
  return `${installation.name} (${installation.tool}) ${installation.tier} ${revision}`;
}

// What the plugin delivered last time, per Tool, from the state file; "mandatory" Skills are not in the lockfile.
function printMandatorySet(context: CommandContext): void {
  const state = readMandatoryState(shelfHomeOf(context));
  context.print('Mandatory Set:');
  const tools = Object.keys(state) as (keyof typeof state)[];
  for (const tool of tools) context.print(`  ${tool}: ${Object.keys(state[tool] ?? {}).sort().join(', ') || '(empty)'}`);
  if (tools.length === 0) context.print('  nothing delivered yet');
}

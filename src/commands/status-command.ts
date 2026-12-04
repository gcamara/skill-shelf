import type { Installation } from '../contracts.ts';
import { readInstallLock } from '../install/install-lock.ts';
import { describeAction, lockFileOf, openLibrary, planForMachine } from './command-context.ts';
import type { CommandContext } from './command-context.ts';

const SHORT_REVISION_LENGTH = 8;

/**
 * Shows what is installed and what `sync` would do; never changes anything.
 *
 * @example await statusCommand(context, [])
 */
export async function statusCommand(context: CommandContext, _args: string[]): Promise<number> {
  const { skills } = await openLibrary(context);
  const lock = readInstallLock(lockFileOf(context));
  context.print(`Installed (${lock.installations.length}):`);
  for (const installation of lock.installations) context.print(`  ${installationLine(installation)}`);
  const plan = planForMachine(context, skills, lock);
  context.print(plan.length === 0 ? 'Sync would change nothing.' : 'Sync would:');
  for (const action of plan) context.print(`  ${describeAction(action)}`);
  return 0;
}

function installationLine(installation: Installation): string {
  const revision = installation.revision.slice(0, SHORT_REVISION_LENGTH);
  return `${installation.name} (${installation.tool}) ${installation.tier} ${revision}`;
}

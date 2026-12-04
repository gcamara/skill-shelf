import type { AgentTarget, Installation, InstallLock } from '../../../src/contracts.ts';
import { addCommand } from '../../../src/commands/add-command.ts';
import type { CommandContext } from '../../../src/commands/command-context.ts';
import { skillFolderOf } from '../../../src/commands/command-context.ts';
import { removeCommand } from '../../../src/commands/remove-command.ts';
import { folderStateOf } from '../../../src/install/folder-state.ts';
import { lockFilePath, readInstallLock } from '../../../src/install/install-lock.ts';
import { selectTargets } from '../../../src/targets/detect-targets.ts';
import type { MachineState, ToolDescriptor } from '../ports.ts';

type BaseContext = Omit<CommandContext, 'targets' | 'print'>;

/**
 * This machine's Tools and lockfile, and by-hand install/remove through the
 * CLI's own commands (User Scope). The commands' printed lines become the
 * error text when one refuses.
 *
 * @example const machine = new CliMachineState(base, allTargets(home))
 */
export class CliMachineState implements MachineState {
  private readonly base: BaseContext;
  private readonly allTargets: AgentTarget[];

  constructor(base: BaseContext, allTargets: AgentTarget[]) {
    this.base = base;
    this.allTargets = allTargets;
  }

  tools(): ToolDescriptor[] {
    return this.allTargets.map((target) => ({ tool: target.tool, label: target.label, detected: target.isDetected() }));
  }

  readLock(): InstallLock {
    return readInstallLock(lockFilePath('user', this.base.projectRoot, this.base.homeDirectory));
  }

  isEdited(installation: Installation): boolean {
    const target = this.allTargets.find((candidate) => candidate.tool === installation.tool);
    if (target === undefined) return false;
    const folder = skillFolderOf({ ...this.base, targets: this.allTargets, print: () => undefined }, target, installation.name);
    return folderStateOf(folder, installation) === 'edited';
  }

  install(name: string): Promise<void> {
    return this.runCommand('add', name, (context) => addCommand(context, [name]));
  }

  remove(name: string): Promise<void> {
    return this.runCommand('remove', name, (context) => removeCommand(context, [name]));
  }

  private async runCommand(verb: string, name: string, command: (context: CommandContext) => Promise<number>): Promise<void> {
    const lines: string[] = [];
    const context: CommandContext = { ...this.base, targets: selectTargets(this.allTargets, undefined), print: (line) => lines.push(line) };
    const exitCode = await command(context);
    if (exitCode !== 0) throw new Error(`Could not ${verb} "${name}": ${lines.join(' ') || `exit code ${exitCode}`}`);
  }
}

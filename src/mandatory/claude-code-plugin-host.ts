import type { PluginHost, ProcessRunner, ToolId } from '../contracts.ts';
import { MARKETPLACE_NAME, PLUGIN_NAME } from './marketplace-builder.ts';
import { ALREADY_PRESENT, NOT_PRESENT, isProgramAvailable, runChecked, runTolerating } from './plugin-commands.ts';

const PLUGIN_ID = `${PLUGIN_NAME}@${MARKETPLACE_NAME}`;

/**
 * Claude Code's plugin system through its `claude plugin` commands: registers the local
 * marketplace once, then installs the Mandatory Set plugin the first time and updates it after.
 *
 * @example await new ClaudeCodePluginHost(new ChildProcessRunner()).install('/home/ana/.skill-shelf/mandatory')
 */
export class ClaudeCodePluginHost implements PluginHost {
  tool: ToolId = 'claude-code';
  private readonly runner: ProcessRunner;

  constructor(runner: ProcessRunner) {
    this.runner = runner;
  }

  isAvailable(): Promise<boolean> {
    return isProgramAvailable(this.runner, this.tool);
  }

  async install(marketplaceRoot: string): Promise<void> {
    await runTolerating(this.runner, this.tool, ['plugin', 'marketplace', 'add', marketplaceRoot], ALREADY_PRESENT);
    await runChecked(this.runner, this.tool, ['plugin', 'marketplace', 'update', MARKETPLACE_NAME]);
    const installed = (await runChecked(this.runner, this.tool, ['plugin', 'list', '--json'])).includes(PLUGIN_ID);
    await runChecked(this.runner, this.tool, ['plugin', installed ? 'update' : 'install', PLUGIN_ID]);
  }

  async uninstall(): Promise<void> {
    await runTolerating(this.runner, this.tool, ['plugin', 'uninstall', PLUGIN_ID], NOT_PRESENT);
    await runTolerating(this.runner, this.tool, ['plugin', 'marketplace', 'remove', MARKETPLACE_NAME], NOT_PRESENT);
  }
}

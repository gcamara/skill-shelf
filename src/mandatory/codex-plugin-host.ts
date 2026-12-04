import type { PluginHost, ProcessRunner, ToolId } from '../contracts.ts';
import { MARKETPLACE_NAME, PLUGIN_NAME } from './marketplace-builder.ts';
import { ALREADY_PRESENT, NOT_PRESENT, isProgramAvailable, runChecked, runTolerating } from './plugin-commands.ts';

const PLUGIN_ID = `${PLUGIN_NAME}@${MARKETPLACE_NAME}`;

/**
 * Codex's plugin system through its `codex plugin` commands. Adding the plugin again on every
 * run is what refreshes its cache: `marketplace upgrade` does not work for local marketplaces.
 *
 * @example await new CodexPluginHost(new ChildProcessRunner()).install('/home/ana/.skill-shelf/mandatory')
 */
export class CodexPluginHost implements PluginHost {
  tool: ToolId = 'codex';
  private readonly runner: ProcessRunner;

  constructor(runner: ProcessRunner) {
    this.runner = runner;
  }

  isAvailable(): Promise<boolean> {
    return isProgramAvailable(this.runner, this.tool);
  }

  async install(marketplaceRoot: string): Promise<void> {
    await runTolerating(this.runner, this.tool, ['plugin', 'marketplace', 'add', marketplaceRoot], ALREADY_PRESENT);
    await runChecked(this.runner, this.tool, ['plugin', 'add', PLUGIN_ID]);
  }

  async uninstall(): Promise<void> {
    await runTolerating(this.runner, this.tool, ['plugin', 'remove', PLUGIN_ID], NOT_PRESENT);
    await runTolerating(this.runner, this.tool, ['plugin', 'marketplace', 'remove', MARKETPLACE_NAME], NOT_PRESENT);
  }
}

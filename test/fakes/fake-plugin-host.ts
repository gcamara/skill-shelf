import type { PluginHost, ToolId } from '../../src/contracts.ts';

/** Records what the Mandatory Set asked of one Tool; can pretend the Tool is missing or that installing fails. */
export class FakePluginHost implements PluginHost {
  tool: ToolId;
  installs: string[] = [];
  uninstalls = 0;
  private readonly available: boolean;
  private readonly failure: string | null;

  constructor(tool: ToolId, options: { available?: boolean; failure?: string } = {}) {
    this.tool = tool;
    this.available = options.available ?? true;
    this.failure = options.failure ?? null;
  }

  async isAvailable(): Promise<boolean> {
    return this.available;
  }

  async install(marketplaceRoot: string): Promise<void> {
    if (this.failure !== null) throw new Error(this.failure);
    this.installs.push(marketplaceRoot);
  }

  async uninstall(): Promise<void> {
    this.uninstalls += 1;
  }
}

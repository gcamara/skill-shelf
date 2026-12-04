import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { AgentTarget, Scope, ToolId } from '../contracts.ts';

/**
 * Codex reads `~/.agents/skills` and `<repo>/.agents/skills`; it counts as
 * present when either `~/.agents` or `~/.codex` exists.
 *
 * @example new CodexTarget('/home/ana').skillsDirectory('project', '/repo') // '/repo/.agents/skills'
 */
export class CodexTarget implements AgentTarget {
  tool: ToolId = 'codex';
  label = 'Codex';
  private readonly homeDirectory: string;

  constructor(homeDirectory: string) {
    this.homeDirectory = homeDirectory;
  }

  skillsDirectory(scope: Scope, projectRoot: string): string {
    const base = scope === 'user' ? this.homeDirectory : projectRoot;
    return join(base, '.agents', 'skills');
  }

  isDetected(): boolean {
    return existsSync(join(this.homeDirectory, '.agents')) || existsSync(join(this.homeDirectory, '.codex'));
  }
}

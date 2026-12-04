import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { AgentTarget, Scope, ToolId } from '../contracts.ts';

/**
 * Claude Code reads `~/.claude/skills` and `<repo>/.claude/skills`.
 *
 * @example new ClaudeCodeTarget('/home/ana').skillsDirectory('user', '/repo') // '/home/ana/.claude/skills'
 */
export class ClaudeCodeTarget implements AgentTarget {
  tool: ToolId = 'claude-code';
  label = 'Claude Code';
  private readonly homeDirectory: string;

  constructor(homeDirectory: string) {
    this.homeDirectory = homeDirectory;
  }

  skillsDirectory(scope: Scope, projectRoot: string): string {
    const base = scope === 'user' ? this.homeDirectory : projectRoot;
    return join(base, '.claude', 'skills');
  }

  isDetected(): boolean {
    return existsSync(join(this.homeDirectory, '.claude'));
  }
}

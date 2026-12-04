import { join } from 'node:path';
import type { AgentTarget, CatalogSkill, Installation, Scope, ToolId } from '../../src/contracts.ts';

/** Skills live under `<root>/user` or `<root>/<projectRoot>/.fake-skills`; no real Tool needed. */
export class FakeAgentTarget implements AgentTarget {
  tool: ToolId;
  label: string;
  private readonly userRoot: string;
  private readonly detected: boolean;

  constructor(tool: ToolId, userRoot: string, detected = true) {
    this.tool = tool;
    this.label = `fake-${tool}`;
    this.userRoot = userRoot;
    this.detected = detected;
  }

  skillsDirectory(scope: Scope, projectRoot: string): string {
    if (scope === 'user') return join(this.userRoot, this.tool, 'skills');
    return join(projectRoot, `.${this.tool}`, 'skills');
  }

  isDetected(): boolean {
    return this.detected;
  }
}

/** Builders shared by the install tests; override only what a test is about. */
export function catalogSkillFixture(overrides: Partial<CatalogSkill> = {}): CatalogSkill {
  return {
    name: 'tdd',
    tier: 'core',
    area: null,
    description: 'fixture',
    relativePath: 'skills/core/tdd',
    absolutePath: '/library/skills/core/tdd',
    revision: 'rev-1',
    ...overrides,
  };
}

export function installationFixture(overrides: Partial<Installation> = {}): Installation {
  return {
    name: 'tdd',
    tool: 'claude-code',
    library: 'https://example.test/library.git',
    commit: 'abc123',
    revision: 'rev-1',
    tier: 'core',
    area: null,
    installedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

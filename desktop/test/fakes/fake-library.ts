import type { CatalogSkill, InstallLock, Installation, LibrarySettings } from '../../../src/contracts.ts';
import type { LibraryReader, LibrarySnapshot, MachineState, ToolDescriptor } from '../../main/ports.ts';

export function skillFixture(overrides: Partial<CatalogSkill> = {}): CatalogSkill {
  const name = overrides.name ?? 'tdd';
  const tier = overrides.tier ?? 'core';
  return {
    name,
    tier,
    area: null,
    description: `${name} description`,
    relativePath: `skills/${tier}/${name}`,
    absolutePath: `/library/skills/${tier}/${name}`,
    revision: 'rev-1',
    ...overrides,
  };
}

export function settingsFixture(overrides: Partial<LibrarySettings> = {}): LibrarySettings {
  return { relayUrl: null, githubClientId: 'Iv1.test', revoked: [], ...overrides };
}

export function snapshotFixture(overrides: Partial<LibrarySnapshot> = {}): LibrarySnapshot {
  return {
    libraryUrl: 'https://github.com/acme/shelf.git',
    commit: 'abc123',
    skills: [skillFixture({ name: 'tdd' }), skillFixture({ name: 'safe-shell', tier: 'always-on' }), skillFixture({ name: 'fix-flaky', tier: 'domain', area: 'web', relativePath: 'skills/domain/web/fix-flaky' })],
    settings: settingsFixture(),
    ownersByName: { tdd: ['@ana'], 'safe-shell': ['@bo'], 'fix-flaky': ['@ana'] },
    ...overrides,
  };
}

/** Serves one snapshot (or fails), counting reads. */
export class FakeLibraryReader implements LibraryReader {
  reads = 0;
  snapshot: LibrarySnapshot;
  failure: Error | null = null;
  markdown = '---\nname: tdd\ndescription: Test first.\n---\nBody\n';

  constructor(snapshot: LibrarySnapshot = snapshotFixture()) {
    this.snapshot = snapshot;
  }

  async read(): Promise<LibrarySnapshot> {
    this.reads += 1;
    if (this.failure !== null) throw this.failure;
    return this.snapshot;
  }

  async skillMarkdown(): Promise<string> {
    return this.markdown;
  }
}

export function installationFixture(overrides: Partial<Installation> = {}): Installation {
  return { name: 'tdd', tool: 'claude-code', library: 'https://github.com/acme/shelf.git', commit: 'abc123', revision: 'rev-1', tier: 'core', area: null, installedAt: '2026-01-01T00:00:00.000Z', ...overrides };
}

export class FakeMachineState implements MachineState {
  installed: string[] = [];
  removed: string[] = [];
  edited = new Set<string>();
  lock: InstallLock = { version: 1, installations: [] };
  descriptors: ToolDescriptor[] = [
    { tool: 'claude-code', label: 'Claude Code', detected: true },
    { tool: 'codex', label: 'Codex', detected: false },
  ];

  tools(): ToolDescriptor[] {
    return this.descriptors;
  }

  readLock(): InstallLock {
    return this.lock;
  }

  isEdited(installation: Installation): boolean {
    return this.edited.has(installation.name);
  }

  async install(name: string): Promise<void> {
    this.installed.push(name);
  }

  async remove(name: string): Promise<void> {
    this.removed.push(name);
  }
}

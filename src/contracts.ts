// The shapes every module agrees on. Vocabulary in CONTEXT.md.
// Type-only file: Node runs the sources with type stripping, so no enums and
// no runtime values here.

export type Tier = 'always-on' | 'core' | 'domain';
export type ToolId = 'claude-code' | 'codex';
export type Scope = 'user' | 'project';

/** One Skill as found in a Library checkout. */
export interface CatalogSkill {
  name: string;
  tier: Tier;
  /** Only Domain Skills have an Area. */
  area: string | null;
  description: string;
  /** POSIX path from the Library root, e.g. `skills/domain/web/fix-flaky-test`. */
  relativePath: string;
  absolutePath: string;
  revision: string;
}

/** A Skill folder that could not become a CatalogSkill, with the reason. */
export interface CheckViolation {
  rule: string;
  /** Library-relative POSIX path of the folder or file the rule failed on. */
  path: string;
  /** Names the value found and what was expected. */
  message: string;
}

export interface Installation {
  name: string;
  tool: ToolId;
  library: string;
  commit: string;
  revision: string;
  tier: Tier;
  area: string | null;
  /** ISO 8601 instant. */
  installedAt: string;
}

export interface InstallLock {
  version: 1;
  installations: Installation[];
}

export interface LibraryCheckout {
  /** Absolute path of the checkout root (the folder that contains `skills/`). */
  path: string;
  commit: string;
}

/** Port: gets a Library onto this machine. */
export interface LibrarySource {
  fetch(url: string, ref: string): Promise<LibraryCheckout>;
}

/** Port: where one Tool reads Skills. */
export interface AgentTarget {
  tool: ToolId;
  label: string;
  /** Absolute directory that holds one folder per Skill. `projectRoot` is used for Project Scope only. */
  skillsDirectory(scope: Scope, projectRoot: string): string;
  /** True when the Tool's user directory exists on this machine. */
  isDetected(): boolean;
}

/** What is on disk where an Installation would live. */
export type FolderState =
  /** No folder. */
  | 'missing'
  /** Folder present, in the lockfile, bytes equal the recorded revision. */
  | 'unchanged'
  /** Folder present, in the lockfile, bytes differ: a Local Edit. */
  | 'edited'
  /** Folder present, not in the lockfile: a Foreign Skill. */
  | 'foreign';

/** One Skill × Tool slot the planner must decide on. */
export interface SyncSlot {
  name: string;
  tool: ToolId;
  /** The Skill in the Library now, or null when it is gone. */
  catalog: CatalogSkill | null;
  /** The lockfile entry, or null when skill-shelf never installed it. */
  installation: Installation | null;
  folder: FolderState;
}

export type SyncAction =
  | { kind: 'install'; name: string; tool: ToolId; skill: CatalogSkill }
  | { kind: 'update'; name: string; tool: ToolId; skill: CatalogSkill }
  | { kind: 'retier'; name: string; tool: ToolId; skill: CatalogSkill }
  | { kind: 'skip-local-edit'; name: string; tool: ToolId }
  | { kind: 'skip-foreign'; name: string; tool: ToolId }
  | { kind: 'report-retired'; name: string; tool: ToolId };

export type Clock = () => Date;

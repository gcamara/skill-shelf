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
  /** True when the Library's settings list this Name as revoked. Absent means false. */
  revoked?: boolean;
}

export type SyncAction =
  | { kind: 'install'; name: string; tool: ToolId; skill: CatalogSkill }
  | { kind: 'update'; name: string; tool: ToolId; skill: CatalogSkill }
  | { kind: 'retier'; name: string; tool: ToolId; skill: CatalogSkill }
  | { kind: 'skip-local-edit'; name: string; tool: ToolId }
  | { kind: 'skip-foreign'; name: string; tool: ToolId }
  | { kind: 'report-retired'; name: string; tool: ToolId }
  /** A Revocation: the copy is removed. `backup` is true when it was a Local Edit and must be kept aside first. */
  | { kind: 'remove-revoked'; name: string; tool: ToolId; backup: boolean };

export type Clock = () => Date;

// ---------------------------------------------------------------------------
// The desktop flow (ARCHITECTURE.md, "Planned: the desktop app").
// ---------------------------------------------------------------------------

/** One Revocation recorded in the Library. */
export interface RevokedItem {
  name: string;
  /** Why it was withdrawn, shown to the people who had it. */
  reason: string;
}

/** `shelf.yml` at the Library root. Every key is optional in the file. */
export interface LibrarySettings {
  /** Base URL of the Relay, e.g. `https://relay.example.org`, or null when the Library has none. */
  relayUrl: string | null;
  /** Client id of the GitHub App the desktop app signs in with, or null when sign-in is not set up. */
  githubClientId: string | null;
  revoked: RevokedItem[];
}

/** "The Library is now at commit X." Carries no content; it only triggers a Sync. */
export interface LibraryEvent {
  /** The Library's git URL, as machines pass it to `--library`. */
  library: string;
  commit: string;
  /** ISO 8601 instant the workflow published it. */
  publishedAt: string;
}

/** Port: a live subscription to one Library's events. */
export interface LibraryEventStream {
  /**
   * Connects and keeps reconnecting until `close()` is called. `onConnected` fires on the
   * first connection and on every reconnect, because a full Sync is due each time.
   */
  subscribe(listener: { onEvent(event: LibraryEvent): void; onConnected(): void; onDisconnected(): void }): { close(): void };
}

/** Port: starts a program and waits for it. The one seam through which `claude` and `codex` are run. */
export interface ProcessRunner {
  run(command: string, args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>;
}

/** Port: one Tool's plugin system, as far as the Mandatory Set needs it. */
export interface PluginHost {
  tool: ToolId;
  /** True when the Tool's command line program can be started on this machine. */
  isAvailable(): Promise<boolean>;
  /** Registers the local marketplace if needed and installs or refreshes the Mandatory Set plugin from it. */
  install(marketplaceRoot: string): Promise<void>;
  /** Uninstalls the Mandatory Set plugin and forgets the marketplace. */
  uninstall(): Promise<void>;
}

/** What one Sync of the Mandatory Set did for one Tool. */
export interface MandatorySyncResult {
  tool: ToolId;
  /** Names in the Mandatory Set now. */
  current: string[];
  added: string[];
  removed: string[];
  /** Names whose content changed. */
  updated: string[];
}

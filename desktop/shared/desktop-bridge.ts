// The contract between the Electron main process and the interface. The main
// process implements DesktopBridge; the interface only ever sees this file.
// Type-only: no runtime values.

import type { Tier, ToolId } from '../../src/contracts.ts';

export interface SignedInPerson {
  /** GitHub handle with the leading `@`. */
  handle: string;
  avatarUrl: string;
  isMaintainer: boolean;
}

export interface ToolStatus {
  tool: ToolId;
  label: string;
  detected: boolean;
  /** Names of the Mandatory Set this Tool holds now. */
  mandatory: string[];
}

export interface DeskOverview {
  libraryUrl: string;
  commit: string;
  /** 'none' when the Library declares no Relay. */
  relay: 'connected' | 'reconnecting' | 'none';
  /** ISO 8601 instant of the last finished Sync, or null before the first. */
  lastSyncAt: string | null;
  tools: ToolStatus[];
  person: SignedInPerson | null;
  /** False when the Library has no GitHub client id, so nobody can sign in. */
  signInAvailable: boolean;
}

export interface CatalogEntry {
  name: string;
  tier: Tier;
  area: string | null;
  description: string;
  owners: string[];
  /** Tools where this machine has it, by copy or through the Mandatory Set. */
  installedIn: ToolId[];
  /** True for Always-on: delivered by the Mandatory Set, cannot be removed here. */
  mandatory: boolean;
  /** True when this machine's copy was changed by hand. */
  localEdit: boolean;
  /** True when the signed-in person is an Owner of it. */
  ownedByMe: boolean;
}

export type ActivityKind = 'installed' | 'updated' | 'removed' | 'revoked' | 'skipped' | 'retired' | 'sync-failed' | 'review-waiting';

export interface ActivityEntry {
  id: string;
  /** ISO 8601 instant. */
  at: string;
  kind: ActivityKind;
  name: string;
  tool: ToolId | null;
  /** One sentence for the history list. */
  detail: string;
  /** True when it was also raised as a system notification. */
  notified: boolean;
}

export interface PullRequestSummary {
  number: number;
  title: string;
  url: string;
  author: string;
  /** Names of the Items it touches. */
  items: string[];
  /** True when the signed-in person's review is what it waits for. */
  waitsOnMe: boolean;
  checkState: 'passing' | 'failing' | 'pending';
}

export interface DeviceSignIn {
  /** The code the person types at `verificationUrl`. */
  userCode: string;
  verificationUrl: string;
  expiresAt: string;
}

export type ProposedChange =
  | { kind: 'edit'; name: string; skillMarkdown: string }
  | { kind: 'promote'; name: string }
  | { kind: 'demote'; name: string; area: string | null }
  | { kind: 'retire'; name: string }
  | { kind: 'revoke'; name: string; reason: string };

export type DeskPush =
  | { kind: 'overview'; overview: DeskOverview }
  | { kind: 'activity'; entry: ActivityEntry }
  | { kind: 'signed-in'; person: SignedInPerson }
  | { kind: 'signed-out' };

/** What the app was started with, for the Settings dialog and the first-run checks. */
export interface DeskSetup {
  libraryUrl: string;
  defaultLibraryUrl: string;
  /** True when the SKILL_SHELF_LIBRARY variable chose the Library, so Settings cannot change it. */
  lockedByEnvironment: boolean;
  /** Programs the app needs and did not find on this machine, e.g. `['git']`. */
  missingPrograms: string[];
}

/** The part of the bridge about the app itself, not about the Library it shows. */
export interface SetupBridge {
  setup(): Promise<DeskSetup>;
  /** Saves another Library for this machine and restarts the app on it. Rejects when the text is neither a GitHub repository URL nor an existing folder. */
  chooseLibrary(libraryUrl: string): Promise<void>;
}

/** The part of the bridge the controller answers: the Library, this machine and GitHub. */
export interface CoreBridge {
  overview(): Promise<DeskOverview>;
  /** The whole catalogue, or one Tier of it: the interface asks for a Tier the first time its tab is opened. */
  catalog(tier?: Tier): Promise<CatalogEntry[]>;
  /** The SKILL.md text of one Skill at the fetched commit, for the editor. */
  skillMarkdown(name: string): Promise<string>;
  /** The `file:` URL of the Skill's folder in the fetched Library, with a trailing slash, so the preview can resolve the images SKILL.md names relative to itself. */
  skillFolderUrl(name: string): Promise<string>;
  install(name: string): Promise<void>;
  remove(name: string): Promise<void>;
  syncNow(): Promise<void>;
  activity(): Promise<ActivityEntry[]>;
  /** Starts GitHub's device flow; a 'signed-in' push follows when the person finishes in the browser. */
  beginSignIn(): Promise<DeviceSignIn>;
  signOut(): Promise<void>;
  pullRequests(): Promise<PullRequestSummary[]>;
  /** Runs the Check on the change, then opens the pull request. Rejects with the violations when the Check fails. */
  propose(change: ProposedChange): Promise<PullRequestSummary>;
  approve(pullRequestNumber: number): Promise<void>;
  /** Registers for pushes from the main process; returns the function that unregisters. */
  onPush(listener: (push: DeskPush) => void): () => void;
}

export interface DesktopBridge extends CoreBridge, SetupBridge {}

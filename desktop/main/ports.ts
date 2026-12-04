// Every seam of the main process. Logic modules depend on these interfaces only;
// the real adapters sit in their own files and the Electron ones are the only
// files that import 'electron'. Type-only: no runtime values.

import type { CatalogSkill, InstallLock, Installation, LibrarySettings, ToolId } from '../../src/contracts.ts';
import type { ProposedChange, PullRequestSummary } from '../shared/desktop-bridge.ts';

export type MachineChangeKind = 'installed' | 'updated' | 'removed' | 'revoked' | 'skipped' | 'retired';

/** One thing a Sync did, or declined to do, on this machine. */
export interface MachineChange {
  kind: MachineChangeKind;
  name: string;
  tool: ToolId;
  /** One sentence for the history list. */
  detail: string;
  /** True when it came through the Mandatory Set; Revocations notify either way. */
  mandatory: boolean;
}

export interface MachineSyncOutcome {
  changes: MachineChange[];
}

/** Port: one full Sync of this machine against the Library (the CLI's `sync`). */
export interface MachineSync {
  run(): Promise<MachineSyncOutcome>;
}

/** The Library as last fetched, with everything the catalogue view needs. */
export interface LibrarySnapshot {
  libraryUrl: string;
  commit: string;
  skills: CatalogSkill[];
  settings: LibrarySettings;
  /** Owners by Skill name, handles with the leading `@`. */
  ownersByName: Record<string, string[]>;
}

/** Port: fetches the Library and reads it. */
export interface LibraryReader {
  read(): Promise<LibrarySnapshot>;
  skillMarkdown(skill: CatalogSkill): Promise<string>;
}

export interface ToolDescriptor {
  tool: ToolId;
  label: string;
  detected: boolean;
}

/** Port: this machine's Tools and lockfile, and the two actions a person may take by hand. */
export interface MachineState {
  tools(): ToolDescriptor[];
  readLock(): InstallLock;
  /** True when the copy on disk differs from the recorded revision (a Local Edit). */
  isEdited(installation: Installation): boolean;
  install(name: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export interface GitHubUser {
  /** Handle with the leading `@`. */
  handle: string;
  avatarUrl: string;
}

export interface ProposalRequest {
  change: ProposedChange;
  /** The Skill the change is about, as in the fetched catalogue. */
  skill: CatalogSkill;
}

/** Port: the Library repository on GitHub, acting with the signed-in person's token. */
export interface GitHubGateway {
  currentUser(): Promise<GitHubUser>;
  /** True when the person can push to or maintain the Library repository. */
  canMaintain(): Promise<boolean>;
  openPullRequests(handle: string): Promise<PullRequestSummary[]>;
  approve(pullRequestNumber: number): Promise<void>;
  propose(request: ProposalRequest): Promise<PullRequestSummary>;
}

export interface DeviceGrant {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  expiresAt: Date;
  intervalSeconds: number;
}

/** Port: GitHub's device flow. `awaitToken` resolves with the access token or rejects on denial or expiry. */
export interface DeviceFlowGateway {
  start(clientId: string): Promise<DeviceGrant>;
  awaitToken(clientId: string, grant: DeviceGrant): Promise<string>;
}

/** Port: where the access token rests. The token never leaves the main process. */
export interface TokenVault {
  load(): string | null;
  save(token: string): void;
  clear(): void;
}

/** Port: OS-level encryption (Electron safeStorage). */
export interface SecretCipher {
  isAvailable(): boolean;
  encrypt(plain: string): Uint8Array;
  decrypt(encrypted: Uint8Array): string;
}

export interface NotificationMessage {
  title: string;
  body: string;
}

export interface Notifier {
  show(message: NotificationMessage): void;
}

export interface LoginItemControl {
  setEnabled(enabled: boolean): void;
}

export interface TimerHandle {
  cancel(): void;
}

export interface Timers {
  every(milliseconds: number, task: () => void): TimerHandle;
}

export interface Sleeper {
  sleep(milliseconds: number): Promise<void>;
}

/** Structured JSON logging; never receives a token. */
export interface Logger {
  warn(event: string, fields: Record<string, string | number | boolean>): void;
}

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  headers: Record<string, string>;
  /** Sent as JSON when present. */
  body?: unknown;
}

export interface HttpResponse {
  status: number;
  /** Parsed JSON body, or null when the body is empty or not JSON. */
  json: unknown;
}

/** Port: the HTTP seam under every GitHub call. */
export interface HttpClient {
  send(request: HttpRequest): Promise<HttpResponse>;
}

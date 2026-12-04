import { pathToFileURL } from 'node:url';
import type { CatalogSkill, Tier } from '../../../src/contracts.ts';
import type { ActivityEntry, CatalogEntry, DeskOverview, DeskPush, DesktopBridge, DeviceSignIn, ProposedChange, PullRequestSummary, SignedInPerson } from '../../shared/desktop-bridge.ts';
import type { ActivityLog } from '../activity/activity-log.ts';
import type { ActivityRecorder } from '../activity/activity-recorder.ts';
import { buildCatalog, revokedNames } from '../catalog/catalog-view.ts';
import { CheckFailedError, checkSkillMarkdown } from '../github/skill-check.ts';
import { assertChangeFitsTier, assertMayInstall, assertMayPropose, assertMayRemove } from '../permissions/permissions.ts';
import type { GitHubGateway, LibrarySnapshot, LoginItemControl, MachineState } from '../ports.ts';
import type { DesktopSettingsStore } from '../settings/desktop-settings.ts';
import type { SyncCoordinator } from '../sync/sync-coordinator.ts';
import { buildOverview } from './overview-builder.ts';
import type { PushHub } from './push-hub.ts';
import type { RelayStatus } from './relay-status.ts';
import type { SignInService } from './sign-in-service.ts';
import type { SnapshotCache } from './snapshot-cache.ts';
import { findSkill } from './snapshot-cache.ts';

export interface DeskControllerDeps {
  libraryUrl: string;
  cache: SnapshotCache;
  machine: MachineState;
  github: GitHubGateway;
  signIn: SignInService;
  coordinator: SyncCoordinator;
  log: ActivityLog;
  recorder: ActivityRecorder;
  push: PushHub;
  relay: RelayStatus;
  settings: DesktopSettingsStore;
  loginItem: LoginItemControl;
  now: () => Date;
  nextId: () => string;
}

/**
 * The whole bridge the interface sees, composed from ports. Permission checks
 * here are defence in depth; GitHub is the real gate.
 *
 * @example const overview = await new DeskController(deps).overview()
 */
export class DeskController implements DesktopBridge {
  private readonly deps: DeskControllerDeps;

  constructor(deps: DeskControllerDeps) {
    this.deps = deps;
  }

  async overview(): Promise<DeskOverview> {
    return buildOverview({
      libraryUrl: this.deps.libraryUrl,
      snapshot: await this.snapshotOrNull(),
      tools: this.deps.machine.tools(),
      relay: this.deps.relay.value(),
      lastSyncAt: this.deps.coordinator.lastSyncAt(),
      person: this.deps.signIn.current(),
    });
  }

  async catalog(tier?: Tier): Promise<CatalogEntry[]> {
    const snapshot = await this.deps.cache.get();
    const rows = buildCatalog({ snapshot, lock: this.deps.machine.readLock(), person: this.deps.signIn.current(), machine: this.deps.machine });
    return tier === undefined ? rows : rows.filter((row) => row.tier === tier);
  }

  async skillMarkdown(name: string): Promise<string> {
    const snapshot = await this.deps.cache.get();
    return this.deps.cache.skillMarkdown(findSkill(snapshot, name));
  }

  async skillFolderUrl(name: string): Promise<string> {
    const snapshot = await this.deps.cache.get();
    return folderUrl(findSkill(snapshot, name).absolutePath);
  }

  async install(name: string): Promise<void> {
    const snapshot = await this.deps.cache.get();
    assertMayInstall(findSkill(snapshot, name), revocationReasons(snapshot));
    await this.deps.machine.install(name);
    this.recordByHand('installed', name, `Installed ${name} from the catalogue.`);
  }

  async remove(name: string): Promise<void> {
    const snapshot = await this.deps.cache.get();
    assertMayRemove(findSkill(snapshot, name));
    await this.deps.machine.remove(name);
    this.recordByHand('removed', name, `Removed ${name} from this machine.`);
  }

  syncNow(): Promise<void> {
    return this.deps.coordinator.request();
  }

  async activity(): Promise<ActivityEntry[]> {
    return this.deps.log.readNewestFirst();
  }

  async beginSignIn(): Promise<DeviceSignIn> {
    const snapshot = await this.deps.cache.get();
    const clientId = snapshot.settings.githubClientId;
    if (clientId === null) throw new Error(`Cannot sign in: Library ${snapshot.libraryUrl} sets no githubClientId in shelf.yml; expected a GitHub App client id.`);
    return this.deps.signIn.begin(clientId);
  }

  async signOut(): Promise<void> {
    this.deps.signIn.signOut();
  }

  async pullRequests(): Promise<PullRequestSummary[]> {
    return this.deps.github.openPullRequests(this.signedInPerson('list pull requests').handle);
  }

  async propose(change: ProposedChange): Promise<PullRequestSummary> {
    const snapshot = await this.deps.cache.get();
    const skill = findSkill(snapshot, change.name);
    assertMayPropose(change, this.deps.signIn.current(), skill, snapshot.ownersByName[skill.name] ?? []);
    assertChangeFitsTier(change, skill);
    if (change.kind === 'edit') this.assertCheckPasses(skill, change.skillMarkdown);
    return this.deps.github.propose({ change, skill });
  }

  async approve(pullRequestNumber: number): Promise<void> {
    this.signedInPerson(`approve pull request #${pullRequestNumber}`);
    await this.deps.github.approve(pullRequestNumber);
  }

  onPush(listener: (push: DeskPush) => void): () => void {
    return this.deps.push.subscribe(listener);
  }

  /** Not on the bridge: the tray menu shows it as a checkbox. */
  startAtLogin(): boolean {
    return this.deps.settings.read().startAtLogin;
  }

  setStartAtLogin(enabled: boolean): void {
    this.deps.settings.update({ startAtLogin: enabled });
    this.deps.loginItem.setEnabled(enabled);
  }

  lastSyncAt(): string | null {
    return this.deps.coordinator.lastSyncAt();
  }

  /** Sends a fresh overview to the interface; used after a Sync and a sign-in change. */
  async pushOverview(): Promise<void> {
    this.deps.push.emit({ kind: 'overview', overview: await this.overview() });
  }

  private assertCheckPasses(skill: CatalogSkill, text: string): void {
    const violations = checkSkillMarkdown(skill, text);
    if (violations.length > 0) throw new CheckFailedError(violations);
  }

  private signedInPerson(action: string): SignedInPerson {
    const person = this.deps.signIn.current();
    if (person === null) throw new Error(`Cannot ${action}: not signed in; expected a signed-in GitHub account.`);
    return person;
  }

  private async snapshotOrNull(): Promise<LibrarySnapshot | null> {
    try {
      return await this.deps.cache.get();
    } catch {
      return this.deps.cache.peek();
    }
  }

  private recordByHand(kind: 'installed' | 'removed', name: string, detail: string): void {
    this.deps.recorder.record([{ id: this.deps.nextId(), at: this.deps.now().toISOString(), kind, name, tool: null, detail, notified: false }]);
  }
}

/** A folder as a URL a relative reference resolves under: the trailing slash is what keeps the last segment. */
function folderUrl(absolutePath: string): string {
  const url = pathToFileURL(absolutePath).toString();
  return url.endsWith('/') ? url : `${url}/`;
}

function revocationReasons(snapshot: LibrarySnapshot): Map<string, string> {
  const names = revokedNames(snapshot);
  return new Map(snapshot.settings.revoked.filter((item) => names.has(item.name)).map((item) => [item.name, item.reason]));
}

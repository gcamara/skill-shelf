import type { ActivityEntry, CatalogEntry, DeskOverview, DeskPush, DeskSetup, DesktopBridge, DeviceSignIn, ProposedChange, PullRequestSummary } from '../../../../shared/desktop-bridge.ts';
import type { Tier } from '../../../../../src/contracts.ts';
import { sampleSkillMarkdown } from './sample-skill-markdown';

/** Long enough to see a loading state, short enough not to be in the way. */
const SAMPLE_DELAY_MS = 350;

const entry = (name: string, tier: Tier, area: string | null, owner: string, description: string, state: Partial<CatalogEntry> = {}): CatalogEntry => ({
  name,
  tier,
  area,
  description,
  owners: [owner],
  installedIn: [],
  mandatory: tier === 'always-on',
  localEdit: false,
  ownedByMe: owner === '@gcamara',
  ...state,
});

const SAMPLE_CATALOG: CatalogEntry[] = [
  entry('open-pull-request', 'always-on', null, '@gcamara', 'Open a pull request with a title and body a reviewer can act on.', { installedIn: ['claude-code', 'codex'] }),
  entry('review-a-diff', 'core', null, '@gcamara', 'Review a diff for defects before it is pushed.', { installedIn: ['claude-code'] }),
  entry('write-a-regression-test', 'core', null, '@ana-ribeiro', 'Write the test that fails before a bug fix and passes after it.'),
  entry('check-accessibility', 'domain', 'web', '@web-team', 'Check a page or component against keyboard, contrast and label rules.', { installedIn: ['codex'], localEdit: true }),
  entry('write-a-safe-migration', 'domain', 'data', '@gcamara', 'Write a database migration that can run on a live table.'),
  entry('trace-a-slow-query', 'domain', 'data', '@data-team', 'Find why one query is slow and which index would fix it.'),
];

const activity = (id: string, at: string, kind: ActivityEntry['kind'], name: string, detail: string): ActivityEntry => ({ id, at, kind, name, tool: null, detail, notified: false });

const SAMPLE_ACTIVITY: ActivityEntry[] = [
  activity('a4', '2026-12-04T14:02:00.000Z', 'removed', 'lint-before-commit', 'lint-before-commit left the Mandatory Set, demoted to Core by @gcamara.'),
  activity('a3', '2026-12-04T14:02:00.000Z', 'updated', 'open-pull-request', 'open-pull-request has a new Revision in Claude Code and Codex.'),
  activity('a2', '2026-12-04T11:47:00.000Z', 'skipped', 'check-accessibility', 'check-accessibility in Codex has a Local Edit and was left alone.'),
  activity('a1', '2026-12-04T11:12:00.000Z', 'review-waiting', 'write-a-regression-test', 'Pull request #14 waits on you: promote write-a-regression-test.'),
];

const SAMPLE_OVERVIEW: DeskOverview = {
  libraryUrl: 'https://github.com/gcamara/skill-shelf.git',
  commit: '3b70d4b',
  relay: 'connected',
  lastSyncAt: '2026-12-04T14:02:00.000Z',
  tools: [
    { tool: 'claude-code', label: 'Claude Code', detected: true, mandatory: ['open-pull-request'] },
    { tool: 'codex', label: 'Codex', detected: true, mandatory: ['open-pull-request'] },
  ],
  person: { handle: '@gcamara', avatarUrl: '', isMaintainer: true },
  signInAvailable: true,
};

/**
 * Stands in for the Electron bridge when the interface runs in a plain browser (`ng serve`).
 * It keeps its state in memory and changes nothing on the machine.
 *
 * @example const rows = await new SampleDeskBridge().catalog('core')
 */
export class SampleDeskBridge implements DesktopBridge {
  private readonly rows: CatalogEntry[] = SAMPLE_CATALOG.map((row) => ({ ...row }));
  private readonly entries: ActivityEntry[] = [...SAMPLE_ACTIVITY];
  private readonly listeners = new Set<(push: DeskPush) => void>();
  private signedIn = true;
  private approved = false;

  overview(): Promise<DeskOverview> {
    return later({ ...SAMPLE_OVERVIEW, person: this.signedIn ? SAMPLE_OVERVIEW.person : null });
  }

  catalog(tier?: Tier): Promise<CatalogEntry[]> {
    return later(this.rows.filter((row) => tier === undefined || row.tier === tier).map((row) => ({ ...row })));
  }

  skillMarkdown(name: string): Promise<string> {
    return later(sampleSkillMarkdown(name, this.rowNamed(name).description));
  }

  skillFolderUrl(name: string): Promise<string> {
    return later(`file:///C:/sample-library/skills/${this.rowNamed(name).tier}/${name}/`);
  }

  async install(name: string): Promise<void> {
    this.rowNamed(name).installedIn = ['claude-code', 'codex'];
    this.record('installed', name, `Installed ${name} from the catalogue.`);
  }

  async remove(name: string): Promise<void> {
    this.rowNamed(name).installedIn = [];
    this.record('removed', name, `Removed ${name} from this machine.`);
  }

  syncNow(): Promise<void> {
    return later(undefined);
  }

  activity(): Promise<ActivityEntry[]> {
    return later([...this.entries]);
  }

  /** The sample "person" finishes at GitHub two seconds after the code is shown. */
  beginSignIn(): Promise<DeviceSignIn> {
    setTimeout(() => this.finishSignIn(), 2000);
    return later({ userCode: 'SAMP-LE00', verificationUrl: 'https://github.com/login/device', expiresAt: '2026-12-04T14:17:00.000Z' });
  }

  async signOut(): Promise<void> {
    this.signedIn = false;
    this.emit({ kind: 'signed-out' });
  }

  private finishSignIn(): void {
    this.signedIn = true;
    if (SAMPLE_OVERVIEW.person !== null) this.emit({ kind: 'signed-in', person: SAMPLE_OVERVIEW.person });
  }

  pullRequests(): Promise<PullRequestSummary[]> {
    return later(this.approved ? [] : [this.pullRequestFor(14, 'Promote write-a-regression-test', 'write-a-regression-test')]);
  }

  propose(change: ProposedChange): Promise<PullRequestSummary> {
    return later(this.pullRequestFor(15, `${change.kind} ${change.name}`, change.name));
  }

  approve(): Promise<void> {
    this.approved = true;
    return later(undefined);
  }

  /** `?missing=git` in the address shows the page a machine without git gets. */
  setup(): Promise<DeskSetup> {
    const missing = new URLSearchParams(location.search).get('missing');
    return later({ libraryUrl: SAMPLE_OVERVIEW.libraryUrl, defaultLibraryUrl: SAMPLE_OVERVIEW.libraryUrl, lockedByEnvironment: false, missingPrograms: missing === null ? [] : [missing] });
  }

  /** The sample has no other Library to restart on, so it answers the way the app refuses a bad one. */
  async chooseLibrary(libraryUrl: string): Promise<void> {
    throw new Error(`Library "${libraryUrl}" is not a GitHub repository; expected https://github.com/<owner>/<repo>.git.`);
  }

  onPush(listener: (push: DeskPush) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private rowNamed(name: string): CatalogEntry {
    const row = this.rows.find((candidate) => candidate.name === name);
    if (row === undefined) throw new Error(`No sample Skill named "${name}"; expected one of ${this.rows.map((candidate) => candidate.name).join(', ')}.`);
    return row;
  }

  private record(kind: ActivityEntry['kind'], name: string, detail: string): void {
    const added = activity(`s${this.entries.length + 1}`, new Date().toISOString(), kind, name, detail);
    this.entries.unshift(added);
    this.emit({ kind: 'activity', entry: added });
  }

  private emit(push: DeskPush): void {
    for (const listener of this.listeners) listener(push);
  }

  private pullRequestFor(number: number, title: string, item: string): PullRequestSummary {
    return { number, title, url: `https://github.com/gcamara/skill-shelf/pull/${number}`, author: '@ana-ribeiro', items: [item], waitsOnMe: true, checkState: 'passing' };
  }
}

function later<T>(value: T): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), SAMPLE_DELAY_MS));
}

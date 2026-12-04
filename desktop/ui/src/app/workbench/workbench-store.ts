import { Injectable, computed, inject, signal } from '@angular/core';
import { reasonOf } from '../bridge/bridge-failure';
import { DESK_BRIDGE, type ActivityEntry, type CatalogEntry, type DeskOverview, type DeskPush, type ProposedChange, type Tier } from '../bridge/desk-bridge';

type RowsByTier = Partial<Record<Tier, CatalogEntry[]>>;

const ALL_TIERS: readonly Tier[] = ['always-on', 'core', 'domain'];

/**
 * The state of the Workbench: which Tier tab is showing, which Skills are open as documents,
 * and what the bridge last said. Every machine change goes through here, so a failure always
 * lands in `notice` instead of vanishing.
 *
 * @example const store = inject(WorkbenchStore); await store.showTier('domain');
 */
@Injectable({ providedIn: 'root' })
export class WorkbenchStore {
  private readonly bridge = inject(DESK_BRIDGE);
  private readonly rowsByTier = signal<RowsByTier>({});

  readonly overview = signal<DeskOverview | null>(null);
  readonly treeTier = signal<Tier>('core');
  readonly query = signal('');
  readonly openNames = signal<string[]>([]);
  readonly activeName = signal<string | null>(null);
  readonly activity = signal<ActivityEntry[]>([]);
  readonly notice = signal<string | null>(null);
  readonly syncing = signal(false);

  readonly searching = computed(() => this.query().trim() !== '');
  /** The showing Tier's Skills, or, while searching, the matches from every Tier. */
  readonly listedRows = computed(() => {
    const rows = this.searching() ? ALL_TIERS.flatMap((tier) => this.rowsByTier()[tier] ?? []) : (this.rowsByTier()[this.treeTier()] ?? []);
    return rows.filter((row) => matchesQuery(row, this.query()));
  });
  readonly listLoaded = computed(() => (this.searching() ? ALL_TIERS : [this.treeTier()]).every((tier) => this.rowsByTier()[tier] !== undefined));
  readonly activeEntry = computed(() => this.entryNamed(this.activeName()));

  /** Loads what the first screen shows and starts listening for pushes. */
  async start(): Promise<void> {
    this.bridge.onPush((push) => void this.applyPush(push));
    await this.guard(async () => {
      const [overview, activity] = await Promise.all([this.bridge.overview(), this.bridge.activity(), this.showTier(this.treeTier())]);
      this.overview.set(overview);
      this.activity.set(activity);
    });
  }

  async showTier(tier: Tier): Promise<void> {
    this.treeTier.set(tier);
    if (this.rowsByTier()[tier] !== undefined) return;
    await this.guard(() => this.loadTier(tier));
  }

  /** A search looks in every Tier, so the first one fetches the Tiers whose tab was never opened. */
  async search(query: string): Promise<void> {
    this.query.set(query);
    if (this.searching() && !this.listLoaded()) await this.guard(() => this.loadWholeCatalog());
  }

  open(name: string): void {
    if (!this.openNames().includes(name)) this.openNames.update((names) => [...names, name]);
    this.activeName.set(name);
  }

  close(name: string): void {
    const remaining = this.openNames().filter((open) => open !== name);
    this.openNames.set(remaining);
    if (this.activeName() === name) this.activeName.set(remaining.at(-1) ?? null);
  }

  entryNamed(name: string | null): CatalogEntry | null {
    if (name === null) return null;
    const rows = Object.values(this.rowsByTier()).flat();
    return rows.find((row) => row.name === name) ?? null;
  }

  async install(name: string): Promise<void> {
    await this.guard(() => this.bridge.install(name));
    await this.reloadLoadedTiers();
  }

  async remove(name: string): Promise<void> {
    await this.guard(() => this.bridge.remove(name));
    await this.reloadLoadedTiers();
  }

  async syncNow(): Promise<void> {
    this.syncing.set(true);
    await this.guard(() => this.bridge.syncNow());
    this.syncing.set(false);
    await this.reloadLoadedTiers();
  }

  /**
   * Opens the pull request for a change. Answers whether it was opened, so a caller keeps
   * what the person typed when it was not; the reason is in the notice.
   *
   * @example if (await store.propose({ kind: 'retire', name: 'review-a-diff' })) form.set(null)
   */
  async propose(change: ProposedChange): Promise<boolean> {
    let opened = false;
    await this.guard(async () => {
      const pullRequest = await this.bridge.propose(change);
      this.notice.set(`Opened pull request #${pullRequest.number}: ${pullRequest.title}`);
      opened = true;
    });
    return opened;
  }

  private async applyPush(push: DeskPush): Promise<void> {
    if (push.kind === 'activity') return this.activity.update((entries) => [push.entry, ...entries]);
    if (push.kind === 'overview') this.overview.set(push.overview);
    else await this.guard(async () => this.overview.set(await this.bridge.overview()));
    // a Sync or a sign-in changes what is installed and what is "mine"
    await this.reloadLoadedTiers();
    await this.settleOpenDocuments();
  }

  /**
   * A Sync can move an open Skill into a Tier whose tab was never opened (a Demotion) or take
   * it out of the Library (a Retirement). The first is found by reading every Tier; the second
   * closes the document and says why, instead of leaving a blank one.
   */
  private async settleOpenDocuments(): Promise<void> {
    if (this.openNames().every((name) => this.entryNamed(name) !== null)) return;
    await this.guard(() => this.loadWholeCatalog());
    const gone = this.openNames().filter((name) => this.entryNamed(name) === null);
    gone.forEach((name) => this.close(name));
    if (gone.length > 0) this.notice.set(`No longer in the Library, closed: ${gone.join(', ')}`);
  }

  private async loadWholeCatalog(): Promise<void> {
    const rows = await this.bridge.catalog();
    this.rowsByTier.set(Object.fromEntries(ALL_TIERS.map((tier) => [tier, rows.filter((row) => row.tier === tier)])));
  }

  private async loadTier(tier: Tier): Promise<void> {
    const rows = await this.bridge.catalog(tier);
    this.rowsByTier.update((loaded) => ({ ...loaded, [tier]: rows }));
  }

  private async reloadLoadedTiers(): Promise<void> {
    const loaded = Object.keys(this.rowsByTier()) as Tier[];
    await this.guard(async () => void (await Promise.all(loaded.map((tier) => this.loadTier(tier)))));
  }

  /** Runs one piece of work against the bridge; a refusal becomes the notice instead of an unhandled rejection. */
  async guard(work: () => Promise<unknown>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.notice.set(reasonOf(error));
    }
  }
}

function matchesQuery(row: CatalogEntry, query: string): boolean {
  const haystack = [row.name, row.area ?? '', row.description, ...row.owners].join(' ').toLowerCase();
  return haystack.includes(query.trim().toLowerCase());
}

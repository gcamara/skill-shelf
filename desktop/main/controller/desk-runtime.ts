import type { LibraryEventStream, LibrarySettings } from '../../../src/contracts.ts';
import type { Logger, TimerHandle, Timers } from '../ports.ts';
import type { SyncCoordinator } from '../sync/sync-coordinator.ts';
import type { DeskController } from './desk-controller.ts';
import type { RelayStatus } from './relay-status.ts';
import type { ReviewWatcher } from './review-watcher.ts';
import type { SignInService } from './sign-in-service.ts';
import type { SnapshotCache } from './snapshot-cache.ts';

/** Review requests do not change the Library, so no Relay event announces them; poll instead. */
export const REVIEW_POLL_MS = 5 * 60 * 1000;

export interface RuntimeDeps {
  libraryUrl: string;
  controller: DeskController;
  coordinator: SyncCoordinator;
  cache: SnapshotCache;
  relay: RelayStatus;
  reviews: ReviewWatcher;
  signIn: SignInService;
  logger: Logger;
  timers: Timers;
  /** Builds the event stream for a Relay; the real one is `relayEventStream`. */
  openStream: (relayUrl: string, libraryUrl: string) => LibraryEventStream;
}

/**
 * The start-up order: Sync once, listen to the Relay when the Library has
 * one, otherwise Sync on a timer. Also what happens after every Sync.
 *
 * @example const runtime = new DeskRuntime(deps); await runtime.start()
 */
export class DeskRuntime {
  private readonly deps: RuntimeDeps;
  private subscription: { close(): void } | null = null;
  private reviewTimer: TimerHandle | null = null;

  constructor(deps: RuntimeDeps) {
    this.deps = deps;
  }

  /** Resolves when the first Sync is done; never rejects, a failed Sync is history. */
  async start(): Promise<void> {
    await this.deps.signIn.restore();
    this.reviewTimer ??= this.deps.timers.every(REVIEW_POLL_MS, () => void this.checkReviews());
    await this.attachRelayIfDeclared();
    if (this.subscription === null) this.deps.coordinator.enableFallbackTimer();
    await this.deps.coordinator.request();
  }

  /** The coordinator's `onFinished`: fresh Library, fresh views, a look at the Relay and at reviews. */
  async afterSync(): Promise<void> {
    this.deps.cache.invalidate();
    await this.attachRelayIfDeclared();
    await this.deps.controller.pushOverview().catch(() => undefined);
    await this.checkReviews();
  }

  async checkReviews(): Promise<void> {
    const person = await this.signedInHandle();
    if (person !== null) await this.deps.reviews.check(person);
  }

  stop(): void {
    this.subscription?.close();
    this.subscription = null;
    this.reviewTimer?.cancel();
    this.reviewTimer = null;
    this.deps.coordinator.disableFallbackTimer();
  }

  private async signedInHandle(): Promise<string | null> {
    const overview = await this.deps.controller.overview();
    return overview.person?.handle ?? null;
  }

  private async attachRelayIfDeclared(): Promise<void> {
    if (this.subscription !== null) return;
    const settings = await this.readSettings();
    if (settings?.relayUrl == null) return;
    this.deps.relay.attached();
    this.deps.coordinator.disableFallbackTimer();
    this.subscription = this.deps.openStream(settings.relayUrl, this.deps.libraryUrl).subscribe({
      onEvent: () => void this.deps.coordinator.request(),
      onConnected: () => {
        this.deps.relay.connected();
        void this.deps.coordinator.request();
      },
      onDisconnected: () => this.deps.relay.disconnected(),
    });
  }

  private async readSettings(): Promise<LibrarySettings | null> {
    try {
      return (await this.deps.cache.get()).settings;
    } catch (error) {
      this.deps.logger.warn('library-unreadable', { reason: error instanceof Error ? error.message : String(error) });
      return null;
    }
  }
}

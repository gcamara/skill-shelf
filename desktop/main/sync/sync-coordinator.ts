import type { SyncListener } from '../activity/sync-reporter.ts';
import type { MachineSync, TimerHandle, Timers } from '../ports.ts';

export const FALLBACK_INTERVAL_MS = 15 * 60 * 1000;

export interface CoordinatorDeps {
  sync: MachineSync;
  listener: SyncListener;
  timers: Timers;
  now: () => Date;
  /** Called after every Sync, failed or not, so views can refresh. */
  onFinished: () => void;
}

/**
 * Runs MachineSync one at a time. A request that arrives while a Sync runs
 * schedules exactly one more after it, however many arrive. A failure is
 * reported and never stops later Syncs.
 *
 * @example await coordinator.request() // resolves when a Sync that started after the call has finished
 */
export class SyncCoordinator {
  private readonly deps: CoordinatorDeps;
  private current: Promise<void> | null = null;
  private rerun = false;
  private timer: TimerHandle | null = null;
  private lastFinished: string | null = null;

  constructor(deps: CoordinatorDeps) {
    this.deps = deps;
  }

  request(): Promise<void> {
    if (this.current !== null) {
      this.rerun = true;
      return this.current;
    }
    this.current = this.loop();
    return this.current;
  }

  /** ISO instant of the last Sync that finished without error, or null. */
  lastSyncAt(): string | null {
    return this.lastFinished;
  }

  /** The fallback for a Library with no Relay: a Sync every 15 minutes. Idempotent. */
  enableFallbackTimer(): void {
    if (this.timer !== null) return;
    this.timer = this.deps.timers.every(FALLBACK_INTERVAL_MS, () => void this.request());
  }

  disableFallbackTimer(): void {
    this.timer?.cancel();
    this.timer = null;
  }

  private async loop(): Promise<void> {
    try {
      do {
        this.rerun = false;
        await this.runOnce();
      } while (this.rerun);
    } finally {
      this.current = null;
    }
  }

  private async runOnce(): Promise<void> {
    try {
      const outcome = await this.deps.sync.run();
      this.lastFinished = this.deps.now().toISOString();
      this.deps.listener.onSuccess(outcome);
    } catch (error) {
      this.deps.listener.onFailure(error instanceof Error ? error.message : `non-error thrown: ${String(error)}`);
    }
    this.deps.onFinished();
  }
}

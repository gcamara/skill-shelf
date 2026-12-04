import type { ActivityEntry } from '../../shared/desktop-bridge.ts';
import type { MachineChange, MachineSyncOutcome, Notifier } from '../ports.ts';
import type { ActivityRecorder } from './activity-recorder.ts';
import { isNotifiable, syncNotification } from './notification-policy.ts';

/** Names the sync coordinator's results in the app's own vocabulary. */
export interface SyncListener {
  onSuccess(outcome: MachineSyncOutcome): void;
  onFailure(message: string): void;
}

export interface ReporterDeps {
  recorder: ActivityRecorder;
  notifier: Notifier;
  now: () => Date;
  nextId: () => string;
}

/**
 * Turns each Sync outcome into history entries and at most one notification.
 *
 * @example coordinator = new SyncCoordinator({ ..., listener: new SyncReporter(deps) })
 */
export class SyncReporter implements SyncListener {
  private readonly deps: ReporterDeps;

  constructor(deps: ReporterDeps) {
    this.deps = deps;
  }

  onSuccess(outcome: MachineSyncOutcome): void {
    const entries = outcome.changes.map((change) => this.entryFor(change));
    this.deps.recorder.record(entries);
    const message = syncNotification(outcome.changes);
    if (message !== null) this.deps.notifier.show(message);
  }

  onFailure(message: string): void {
    const entry: ActivityEntry = {
      id: this.deps.nextId(),
      at: this.deps.now().toISOString(),
      kind: 'sync-failed',
      name: 'sync',
      tool: null,
      detail: message,
      notified: false,
    };
    this.deps.recorder.record([entry]);
  }

  private entryFor(change: MachineChange): ActivityEntry {
    return {
      id: this.deps.nextId(),
      at: this.deps.now().toISOString(),
      kind: change.kind,
      name: change.name,
      tool: change.tool,
      detail: change.detail,
      notified: isNotifiable(change),
    };
  }
}

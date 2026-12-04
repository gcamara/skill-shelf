import type { ActivityEntry } from '../../shared/desktop-bridge.ts';
import type { PushHub } from '../controller/push-hub.ts';
import type { ActivityLog } from './activity-log.ts';

/**
 * Writes entries to the history and tells the interface about each one.
 *
 * @example recorder.record([entry])
 */
export class ActivityRecorder {
  private readonly log: ActivityLog;
  private readonly push: PushHub;

  constructor(log: ActivityLog, push: PushHub) {
    this.log = log;
    this.push = push;
  }

  record(entries: ActivityEntry[]): void {
    this.log.append(entries);
    for (const entry of entries) this.push.emit({ kind: 'activity', entry });
  }
}

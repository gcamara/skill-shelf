import type { ActivityEntry, PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { ActivityRecorder } from '../activity/activity-recorder.ts';
import { reviewNotification } from '../activity/notification-policy.ts';
import type { GitHubGateway, Logger, Notifier } from '../ports.ts';
import type { DesktopSettingsStore } from '../settings/desktop-settings.ts';

export interface ReviewWatcherDeps {
  github: GitHubGateway;
  settings: DesktopSettingsStore;
  recorder: ActivityRecorder;
  notifier: Notifier;
  logger: Logger;
  now: () => Date;
  nextId: () => string;
}

/**
 * Raises a notification for pull requests that newly wait on the person, once
 * each. Failures are logged and swallowed: a flaky network must not break Sync.
 *
 * @example await watcher.check('@ana')
 */
export class ReviewWatcher {
  private readonly deps: ReviewWatcherDeps;

  constructor(deps: ReviewWatcherDeps) {
    this.deps = deps;
  }

  async check(handle: string): Promise<void> {
    try {
      const waiting = (await this.deps.github.openPullRequests(handle)).filter((pr) => pr.waitsOnMe);
      this.announceNew(waiting);
    } catch (error) {
      this.deps.logger.warn('review-check-failed', { reason: error instanceof Error ? error.message : String(error) });
    }
  }

  private announceNew(waiting: PullRequestSummary[]): void {
    const seen = new Set(this.deps.settings.read().seenReviewRequests);
    const fresh = waiting.filter((pr) => !seen.has(pr.number));
    // Only numbers still waiting are kept, so the list cannot grow forever.
    this.deps.settings.update({ seenReviewRequests: waiting.map((pr) => pr.number) });
    if (fresh.length === 0) return;
    this.deps.recorder.record(fresh.map((pr) => this.entryFor(pr)));
    const message = reviewNotification(fresh);
    if (message !== null) this.deps.notifier.show(message);
  }

  private entryFor(pr: PullRequestSummary): ActivityEntry {
    return {
      id: this.deps.nextId(),
      at: this.deps.now().toISOString(),
      kind: 'review-waiting',
      name: `#${pr.number}`,
      tool: null,
      detail: `${pr.title} by ${pr.author} waits on your review.`,
      notified: true,
    };
  }
}

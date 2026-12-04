import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AccountDesk } from './account-desk';
import { ActivityConsole } from './side-panels';

/**
 * The pull requests the signed-in person can see, with the ones waiting on their review first
 * in line for an Approve.
 *
 * @example <app-review-list />
 */
@Component({
  selector: 'app-review-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (pullRequest of account.pullRequests(); track pullRequest.number) {
      <div class="line">
        <span class="mono muted">#{{ pullRequest.number }}</span>
        <span class="check" [class]="'check ' + pullRequest.checkState">{{ pullRequest.checkState }}</span>
        <span class="cut title">{{ pullRequest.title }}</span>
        <span class="mono muted">{{ pullRequest.author }}</span>
        <button class="btn" (click)="open(pullRequest.url)">Open on GitHub</button>
        @if (pullRequest.waitsOnMe) {
          <button class="btn primary" [disabled]="pullRequest.checkState !== 'passing'" (click)="account.approve(pullRequest.number)">Approve</button>
        }
      </div>
    } @empty {
      <div class="muted empty">{{ account.person() === null ? 'Sign in to see the pull requests that wait on you.' : 'No open pull request.' }}</div>
    }
  `,
  styles: `
    :host { display: block; overflow: auto; padding: 6px 16px; user-select: text; }
    .line { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
    .title { flex: 1; }
    .btn { height: 26px; }
    .check { font: 600 10px var(--mono); text-transform: uppercase; }
    .passing { color: var(--ok); }
    .failing { color: var(--bad); }
    .pending { color: var(--warn); }
    .empty { padding: 4px 0; }
  `,
})
export class ReviewList {
  protected readonly account = inject(AccountDesk);

  protected open(url: string): void {
    window.open(url, '_blank', 'noopener');
  }
}

/**
 * The strip under the document: what changed on this machine, and what waits on a review.
 *
 * @example <app-bottom-panel />
 */
@Component({
  selector: 'app-bottom-panel',
  imports: [ActivityConsole, ReviewList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabstrip" role="tablist" aria-label="Bottom panel">
      <button role="tab" [attr.aria-selected]="showing() === 'activity'" (click)="showing.set('activity')">Activity</button>
      <button role="tab" [attr.aria-selected]="showing() === 'reviews'" (click)="showing.set('reviews')">Reviews{{ account.waitingOnMe() > 0 ? ' (' + account.waitingOnMe() + ')' : '' }}</button>
    </div>
    @if (showing() === 'activity') {
      <app-activity-console role="tabpanel" />
    } @else {
      <app-review-list role="tabpanel" />
    }
  `,
  styles: `
    :host { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; border-top: 1px solid var(--line); background: var(--panel); }
    .tabstrip { padding: 0 8px; }
    .tabstrip button { height: 28px; font-size: 12px; }
  `,
})
export class BottomPanel {
  protected readonly account = inject(AccountDesk);
  protected readonly showing = signal<'activity' | 'reviews'>('activity');
}

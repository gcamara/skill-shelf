import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AccountDesk } from './account-desk';

/**
 * The account corner of the top bar: sign in with GitHub's device flow, or who is signed in.
 * The code is shown here and typed at GitHub in the system browser; the app never sees a password.
 *
 * @example <app-account-control />
 */
@Component({
  selector: 'app-account-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (account.person(); as person) {
      <span class="mono who">{{ person.handle }}{{ person.isMaintainer ? ' · Maintainer' : '' }}</span>
      <button class="btn" (click)="account.signOut()">Sign out</button>
    } @else if (account.pendingSignIn(); as pending) {
      <span class="muted">Type this code at GitHub</span>
      <strong class="mono code">{{ pending.userCode }}</strong>
      <button class="btn primary" (click)="openGitHub(pending.verificationUrl)">Open GitHub</button>
      <button class="btn" (click)="account.pendingSignIn.set(null)">Cancel</button>
    } @else if (account.signInAvailable()) {
      <button class="btn" (click)="account.beginSignIn()">Sign in</button>
    }
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 8px; }
    .who { color: var(--muted); }
    .code { font-size: 14px; letter-spacing: 0.08em; user-select: text; }
  `,
})
export class AccountControl {
  protected readonly account = inject(AccountDesk);

  /** `window.open` never opens a window here: the main process hands an https address to the system browser. */
  protected openGitHub(url: string): void {
    window.open(url, '_blank', 'noopener');
  }
}

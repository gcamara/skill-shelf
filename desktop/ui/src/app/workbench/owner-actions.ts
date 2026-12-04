import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import type { CatalogEntry, ProposedChange } from '../bridge/desk-bridge';
import { AccountDesk } from './account-desk';
import { ownersLineOf } from './skill-facts';
import { WorkbenchStore } from './workbench-store';

/** The two actions that need one more answer before they can become a pull request. */
type OpenForm = 'demote-to-area' | 'revoke' | null;

/**
 * Who owns a Skill and what its Owner or a Maintainer may propose: Promotion, Demotion,
 * Retirement, Revocation. Every one opens a pull request; nothing changes until it is merged.
 *
 * @example <app-owner-actions [entry]="entry" />
 */
@Component({
  selector: 'app-owner-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="facts">
      <dt>Owner</dt>
      <dd class="mono">{{ owners() }}</dd>
      <dt>Tier</dt>
      <dd>{{ entry().tier }}{{ entry().area === null ? '' : ', Area ' + entry().area }}</dd>
    </dl>
    @if (!account.mayManage(entry())) {
      <p class="muted note">Only the Owner or a Maintainer can edit, promote, demote, retire or revoke this Skill.</p>
    } @else {
      <div class="actions">
        @if (entry().tier !== 'always-on') {
          <button class="btn" (click)="propose({ kind: 'promote', name: entry().name })">Promote</button>
        }
        @if (entry().tier === 'always-on') {
          <button class="btn" (click)="propose({ kind: 'demote', name: entry().name, area: null })">Demote to Core</button>
        }
        @if (entry().tier === 'core') {
          <button class="btn" (click)="form.set('demote-to-area')">Demote to Domain</button>
        }
        <button class="btn" (click)="propose({ kind: 'retire', name: entry().name })">Retire</button>
        <button class="btn danger" (click)="form.set('revoke')">Revoke</button>
      </div>
      @if (form() === 'demote-to-area') {
        <div class="form">
          <label>Area it moves into <input #area type="text" placeholder="web" (input)="typed.update(count)" /></label>
          <button class="btn primary" [disabled]="area.value.trim() === ''" (click)="propose({ kind: 'demote', name: entry().name, area: area.value.trim() })">Open pull request</button>
          <button class="btn" (click)="form.set(null)">Cancel</button>
        </div>
      }
      @if (form() === 'revoke') {
        <div class="form">
          <label>Why it is harmful <input #reason type="text" placeholder="Leaks the repository token" (input)="typed.update(count)" /></label>
          <button class="btn danger" [disabled]="reason.value.trim() === ''" (click)="propose({ kind: 'revoke', name: entry().name, reason: reason.value.trim() })">Revoke on every machine</button>
          <button class="btn" (click)="form.set(null)">Cancel</button>
        </div>
      }
      <p class="muted note">Each action opens a pull request. Other machines change after it is approved and merged.</p>
    }
  `,
  styles: `
    :host { display: block; padding: 16px; }
    .actions, .form { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 16px; }
    .form label { display: flex; align-items: center; gap: 8px; color: var(--muted); }
    .form input { height: 32px; width: 240px; padding: 0 8px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--bg); color: var(--text); font: inherit; }
    .note { margin: 12px 0 0; }
  `,
})
export class OwnerActions {
  readonly entry = input.required<CatalogEntry>();

  protected readonly account = inject(AccountDesk);
  private readonly store = inject(WorkbenchStore);

  protected readonly owners = computed(() => ownersLineOf(this.entry()));
  /** Closed again whenever another Skill is shown, so a half-filled form never follows it. */
  protected readonly form = linkedSignal<string, OpenForm>({ source: () => this.entry().name, computation: () => null });

  /** Zoneless: a template reference does not re-render on typing, so each keystroke bumps this. */
  protected readonly typed = signal(0);
  protected readonly count = (keystrokes: number): number => keystrokes + 1;

  protected async propose(change: ProposedChange): Promise<void> {
    // a refused proposal leaves the form open, so the Area or the reason is not typed twice
    if (await this.store.propose(change)) this.form.set(null);
  }
}

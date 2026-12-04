import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { WorkbenchStore } from './workbench-store';

/**
 * One tab per open Skill. Switching is instant: it happens dozens of times a session.
 *
 * @example <app-document-tabs />
 */
@Component({
  selector: 'app-document-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (name of store.openNames(); track name) {
      <div class="tab" role="tab" [attr.aria-selected]="store.activeName() === name">
        <button class="open mono" (click)="store.open(name)">{{ name }}</button>
        <button class="close" [attr.aria-label]="'Close ' + name" (click)="store.close(name)">×</button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; min-height: 34px; background: var(--panel); border-bottom: 1px solid var(--line); overflow-x: auto; }
    .tab { display: flex; align-items: center; gap: 4px; height: 34px; padding: 0 6px 0 4px; border-right: 1px solid var(--line); white-space: nowrap; box-shadow: inset 0 2px 0 transparent; }
    .tab[aria-selected='true'] { background: var(--bg); box-shadow: inset 0 2px 0 var(--accent); }
    .open { height: 26px; padding: 0 8px; border: 0; border-radius: 4px; background: transparent; }
    .close { width: 20px; height: 20px; border: 0; border-radius: 4px; background: transparent; color: var(--muted); }
    @media (hover: hover) and (pointer: fine) { .close:hover { background: var(--raised); color: var(--text); } }
  `,
})
export class DocumentTabs {
  protected readonly store = inject(WorkbenchStore);
}

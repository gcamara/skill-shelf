import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { CatalogEntry, Tier } from '../bridge/desk-bridge';
import { dotClassOf } from './skill-facts';
import { WorkbenchStore } from './workbench-store';

interface RowGroup {
  /** The Area, or the Tier while searching. Null when the group needs no heading. */
  heading: string | null;
  rows: CatalogEntry[];
}

/**
 * The Library, one tab per Tier. A tab's Skills are fetched the first time it is opened and
 * kept after that; until they arrive the list shows a skeleton of its own shape. A search
 * leaves the tabs: it lists the matches from every Tier.
 *
 * @example <app-library-tree />
 */
@Component({
  selector: 'app-library-tree',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tabstrip" role="tablist" aria-label="Tiers">
      @for (tab of tabs; track tab.tier) {
        <button role="tab" [attr.aria-selected]="!store.searching() && store.treeTier() === tab.tier" (click)="store.showTier(tab.tier)">{{ tab.label }}</button>
      }
    </div>
    <div class="list" role="tabpanel">
      @if (!store.listLoaded()) {
        <div aria-busy="true" aria-label="Loading">
          <div class="skeleton" style="width: 70%"></div>
          <div class="skeleton" style="width: 55%"></div>
          <div class="skeleton" style="width: 64%"></div>
        </div>
      } @else {
        @for (group of groups(); track group.heading) {
          @if (group.heading !== null) {
            <h3><span>{{ group.heading }}</span><span class="mono">{{ group.rows.length }}</span></h3>
          }
          @for (row of group.rows; track row.name) {
            <button class="row" [attr.aria-current]="store.activeName() === row.name" (click)="store.open(row.name)">
              <span [class]="dotClass(row)" aria-hidden="true"></span>
              <span class="cut mono name">{{ row.name }}</span>
            </button>
          }
        } @empty {
          <p class="muted empty">{{ store.searching() ? 'No Skill matches in any Tier.' : 'No Skill in this Tier.' }}</p>
        }
      }
    </div>
  `,
  styles: `
    :host { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; border-right: 1px solid var(--line); background: var(--panel); }
    .tabstrip button { flex: 1; padding: 0 4px; }
    .list { overflow: auto; padding: 8px 4px; }
    h3 { display: flex; justify-content: space-between; margin: 8px 8px 2px; font: 600 11px system-ui; letter-spacing: 0.05em; text-transform: uppercase; color: var(--muted); }
    .row { height: 28px; padding: 0 8px 0 14px; border-radius: 4px; }
    .name { flex: 1; }
    .empty { margin: 0; padding: 8px 12px; }
  `,
})
export class LibraryTree {
  protected readonly store = inject(WorkbenchStore);
  protected readonly tabs: ReadonlyArray<{ tier: Tier; label: string }> = [
    { tier: 'always-on', label: 'Always-on' },
    { tier: 'core', label: 'Core' },
    { tier: 'domain', label: 'Domain' },
  ];
  protected readonly dotClass = dotClassOf;

  /**
   * Domain Skills grouped by Area; the other Tiers are one group with no heading. While
   * searching the matches come from every Tier, so the Tier is the heading.
   */
  protected readonly groups = computed<RowGroup[]>(() => {
    const rows = this.store.listedRows();
    const headingOf = (row: CatalogEntry): string | null => (this.store.searching() ? row.tier : row.area);
    const headings = [...new Set(rows.map(headingOf))];
    return headings.map((heading) => ({ heading, rows: rows.filter((row) => headingOf(row) === heading) }));
  });
}

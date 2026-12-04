import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { ActivityKind } from '../bridge/desk-bridge';
import { AccountDesk } from './account-desk';
import { machineStateOf, ownersLineOf } from './skill-facts';
import { WorkbenchStore } from './workbench-store';

const KIND_TONE: Record<ActivityKind, string> = {
  installed: 'ok',
  updated: 'ok',
  removed: 'bad',
  revoked: 'bad',
  'sync-failed': 'bad',
  skipped: 'warn',
  retired: 'warn',
  'review-waiting': 'warn',
};

const clockTime = (instant: string): string => new Date(instant).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * What changed on this machine, newest first.
 *
 * @example <app-activity-console />
 */
@Component({
  selector: 'app-activity-console',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (line of lines(); track line.id) {
      <div><span class="muted gap">{{ line.time }}</span><span class="gap" [class]="'gap ' + line.tone">{{ line.kind }}</span>{{ line.detail }}@if (line.tool !== '') {<span class="muted tool">{{ line.tool }}</span>}</div>
    } @empty {
      <div class="muted">Nothing has changed on this machine yet.</div>
    }
  `,
  styles: `
    :host { display: block; overflow: auto; padding: 6px 16px; font: 12px/1.8 var(--mono); user-select: text; }
    /* Angular drops the spaces between inline elements, so the gap is a margin */
    .gap { margin-right: 8px; }
    .tool { margin-left: 8px; }
    .ok { color: var(--ok); }
    .bad { color: var(--bad); }
    .warn { color: var(--warn); }
  `,
})
export class ActivityConsole {
  private readonly store = inject(WorkbenchStore);
  /** The Tool is named beside a line, because the same Skill arrives once per Tool. */
  protected readonly lines = computed(() => {
    const labels = new Map((this.store.overview()?.tools ?? []).map((tool) => [tool.tool, tool.label]));
    return this.store.activity().map((entry) => ({ id: entry.id, time: clockTime(entry.at), kind: entry.kind, tone: KIND_TONE[entry.kind], detail: entry.detail, tool: entry.tool === null ? '' : (labels.get(entry.tool) ?? entry.tool) }));
  });
}

/**
 * The facts of the open Skill that stay in view whatever tab the document shows.
 *
 * @example <app-skill-inspector />
 */
@Component({
  selector: 'app-skill-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.activeEntry(); as entry) {
      <div><div class="muted">Owner</div><div class="mono">{{ owners() }}</div></div>
      <div><div class="muted">This machine</div><div>{{ machineState() }}</div></div>
      <div><div class="muted">About</div><div>{{ entry.description }}</div></div>
    } @else {
      <div class="muted">Open a Skill to see who owns it and where it is installed.</div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; padding: 14px; overflow: auto; border-left: 1px solid var(--line); background: var(--panel); user-select: text; }
  `,
})
export class SkillInspector {
  protected readonly store = inject(WorkbenchStore);
  protected readonly owners = computed(() => this.describe(ownersLineOf));
  protected readonly machineState = computed(() => this.describe(machineStateOf));

  private describe(fact: (entry: NonNullable<ReturnType<WorkbenchStore['activeEntry']>>) => string): string {
    const entry = this.store.activeEntry();
    return entry === null ? '' : fact(entry);
  }
}

const RELAY_TEXT = { connected: 'Listening for changes', reconnecting: 'Reconnecting', none: 'No live updates, syncs on open' } as const;

/**
 * The strip at the bottom: is the app hearing the Library, when it last synced, which Tools.
 *
 * @example <app-status-strip />
 */
@Component({
  selector: 'app-status-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.overview(); as overview) {
      <span class="relay"><span class="dot" [class.here]="overview.relay === 'connected'" [class.edited]="overview.relay === 'reconnecting'" aria-hidden="true"></span>{{ relayText() }}</span>
      <span>{{ lastSync() }}</span>
      <span class="mono">{{ overview.commit.slice(0, 7) }}</span>
      <span class="spacer"></span>
      <span>{{ tools() }}</span>
      @if (account.waitingOnMe() > 0) {
        <span>{{ account.waitingOnMe() }} {{ account.waitingOnMe() === 1 ? 'review' : 'reviews' }} waiting</span>
      }
    } @else {
      <span>Reading the Library</span>
    }
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 14px; padding: 4px 12px; border-top: 1px solid var(--line); background: var(--panel); font-size: 12px; color: var(--muted); }
    .relay { display: inline-flex; align-items: center; gap: 6px; }
    .spacer { flex: 1; }
  `,
})
export class StatusStrip {
  protected readonly store = inject(WorkbenchStore);
  protected readonly account = inject(AccountDesk);
  protected readonly relayText = computed(() => RELAY_TEXT[this.store.overview()?.relay ?? 'none']);
  protected readonly lastSync = computed(() => {
    const at = this.store.overview()?.lastSyncAt ?? null;
    return at === null ? 'Not synced yet' : `Last sync ${clockTime(at)}`;
  });
  protected readonly tools = computed(() => {
    const detected = (this.store.overview()?.tools ?? []).filter((tool) => tool.detected).map((tool) => tool.label);
    return detected.length > 0 ? detected.join(' · ') : 'No Tool found on this machine';
  });
}

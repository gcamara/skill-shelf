import type { MandatorySyncResult, SyncAction, ToolId } from '../../src/contracts.ts';
import type { MachineChange, MachineSync, MachineSyncOutcome } from './ports.ts';

/**
 * TODO(wiring): this is the ONE file that depends on the shape of the CLI's
 * `runSync` report. compose-real.ts already passes the real `runSync` here, and
 * its SyncReport (actions, mandatory, plus backups and commit) is structurally
 * assignable to the shape assumed below. Assumed, to re-check if SyncReport changes:
 *
 *   runSync(context: CommandContext, options: { dryRun: boolean }): Promise<SyncReport>
 *   SyncReport = { actions: SyncAction[]; mandatory: MandatorySyncResult[] }
 *
 * `actions` is the plan that was applied, `mandatory` what the Mandatory Set
 * step did per Tool. If the real report differs, change `AssumedSyncReport`
 * and `changesFromReport` only. The function is injected, so nothing in the
 * app imports sync-command.ts directly.
 */
export interface AssumedSyncReport {
  actions: SyncAction[];
  mandatory: MandatorySyncResult[];
}

export type RunSync = () => Promise<AssumedSyncReport>;

/**
 * The MachineSync port over the CLI's sync.
 *
 * @example const sync = new CliMachineSync(() => runSync(context, { dryRun: false }))
 */
export class CliMachineSync implements MachineSync {
  private readonly runSync: RunSync;

  constructor(runSync: RunSync) {
    this.runSync = runSync;
  }

  async run(): Promise<MachineSyncOutcome> {
    return { changes: changesFromReport(await this.runSync()) };
  }
}

/**
 * Turns the CLI's report into the app's own change list.
 *
 * @example changesFromReport({ actions: [], mandatory: [] }) // []
 */
export function changesFromReport(report: AssumedSyncReport): MachineChange[] {
  return [...report.actions.flatMap(changeFromAction), ...report.mandatory.flatMap(changesFromMandatory)];
}

function changeFromAction(action: SyncAction): MachineChange[] {
  const base = { name: action.name, tool: action.tool, mandatory: false };
  if (action.kind === 'install') return [{ ...base, kind: 'installed', detail: `Installed ${action.name}.` }];
  if (action.kind === 'update') return [{ ...base, kind: 'updated', detail: `Updated ${action.name} to the Library's version.` }];
  if (action.kind === 'retier') return [{ ...base, kind: 'updated', detail: `${action.name} moved to ${action.skill.tier}; files unchanged.` }];
  if (action.kind === 'skip-local-edit') return [{ ...base, kind: 'skipped', detail: `${action.name} was edited here, so it was left alone.` }];
  if (action.kind === 'skip-foreign') return [{ ...base, kind: 'skipped', detail: `A skill named ${action.name} that skill-shelf did not install already exists.` }];
  if (action.kind === 'report-retired') return [{ ...base, kind: 'retired', detail: `${action.name} was retired from the Library; it is still installed here.` }];
  return [{ ...base, kind: 'revoked', detail: `${action.name} was revoked and removed${action.backup ? '; your edited copy was backed up' : ''}.` }];
}

function changesFromMandatory(result: MandatorySyncResult): MachineChange[] {
  const make = (kind: MachineChange['kind'], names: string[], verb: string): MachineChange[] => names.map((name) => mandatoryChange(result.tool, kind, name, verb));
  return [...make('installed', result.added, 'added to'), ...make('updated', result.updated, 'updated in'), ...make('removed', result.removed, 'removed from')];
}

function mandatoryChange(tool: ToolId, kind: MachineChange['kind'], name: string, verb: string): MachineChange {
  return { kind, name, tool, mandatory: true, detail: `${name} was ${verb} the Mandatory Set.` };
}

import type { CatalogSkill, InstallLock, Installation, MandatorySyncResult, SyncAction, ToolId } from '../contracts.ts';
import { readInstallLock, withInstallation, withoutInstallation, writeInstallLock } from '../install/install-lock.ts';
import { backupInstalledSkill, installSkill, removeInstalledSkill } from '../install/skill-installer.ts';
import { mandatoryMembers, syncMandatorySet } from '../mandatory/mandatory-set.ts';
import { backupRootOf, describeAction, lockFileOf, openLibrary, planForMachine, shelfHomeOf, skillFolderOf, targetForTool } from './command-context.ts';
import type { CommandContext, OpenedLibrary } from './command-context.ts';

/** A Local Edit of a revoked Skill that was moved aside before removal. */
export interface KeptBackup {
  name: string;
  tool: ToolId;
  path: string;
}

/**
 * What one Sync did, or with `dryRun` what it would do. Nothing in it is printed text, so a
 * program that is not the command line (the desktop app) can show it its own way.
 */
export interface SyncReport {
  dryRun: boolean;
  /** The Library commit this Sync was made against. */
  commit: string;
  /** The planned copy actions; with `dryRun: false` they were all applied (skips are notes). */
  actions: SyncAction[];
  backups: KeptBackup[];
  /** What changed per Tool in the Mandatory Set; empty in Project Scope and on a dry run. */
  mandatory: MandatorySyncResult[];
  /** On a dry run in User Scope: the names the Mandatory Set would hold. Otherwise null. */
  mandatoryPreview: string[] | null;
}

/**
 * Brings the machine in line with the Library: copies for Core and Domain Skills, removal of
 * revoked ones and, in User Scope, the Mandatory Set plugin for every available Tool.
 * With `dryRun` it only plans and calls no Tool.
 *
 * @example const report = await runSync(context, { dryRun: false }); report.mandatory.length
 */
export async function runSync(context: CommandContext, options: { dryRun: boolean }): Promise<SyncReport> {
  const library = await openLibrary(context);
  const revokedNames = library.settings.revoked.map((item) => item.name);
  const lock = readInstallLock(lockFileOf(context));
  const actions = planForMachine(context, library.skills, lock, revokedNames);
  const userScope = context.scope === 'user';
  if (options.dryRun) {
    const preview = userScope ? mandatoryMembers(library.skills, revokedNames).map((skill) => skill.name) : null;
    return { dryRun: true, commit: library.commit, actions, backups: [], mandatory: [], mandatoryPreview: preview };
  }
  const applied = applyPlan(context, lock, actions, library.commit);
  writeInstallLock(lockFileOf(context), applied.lock);
  const mandatory = userScope ? await deliverMandatorySet(context, library, revokedNames) : [];
  return { dryRun: false, commit: library.commit, actions, backups: applied.backups, mandatory, mandatoryPreview: null };
}

function deliverMandatorySet(context: CommandContext, library: OpenedLibrary, revokedNames: string[]): Promise<MandatorySyncResult[]> {
  // `--tool` narrows the targets; a Tool the person left out gets no plugin either.
  const hosts = context.pluginHosts.filter((host) => context.targets.some((target) => target.tool === host.tool));
  return syncMandatorySet({ skills: library.skills, revokedNames, commit: library.commit, shelfHome: shelfHomeOf(context), hosts });
}

/**
 * Command line face of `runSync`: prints each action, each Mandatory Set change and a summary.
 * With `--dry-run` in args it prints the plan and changes nothing.
 *
 * @example const code = await syncCommand(context, ['--dry-run'])
 */
export async function syncCommand(context: CommandContext, args: string[]): Promise<number> {
  const report = await runSync(context, { dryRun: args.includes('--dry-run') });
  for (const action of report.actions) context.print(describeAction(action, backupRootOf(context)));
  for (const backup of report.backups) context.print(`kept ${backup.name} (${backup.tool}) edited copy at ${backup.path}`);
  for (const line of mandatoryLines(report)) context.print(line);
  context.print(summaryLine(report));
  return 0;
}

function mandatoryLines(report: SyncReport): string[] {
  if (report.mandatoryPreview !== null) return [`mandatory set would hold: ${report.mandatoryPreview.join(', ') || '(nothing)'}`];
  return report.mandatory.flatMap((result) => [
    ...result.added.map((name) => `mandatory + ${name} (${result.tool})`),
    ...result.removed.map((name) => `mandatory - ${name} (${result.tool})`),
    ...result.updated.map((name) => `mandatory ~ ${name} (${result.tool})`),
  ]);
}

interface AppliedPlan {
  lock: InstallLock;
  backups: KeptBackup[];
}

function applyPlan(context: CommandContext, lock: InstallLock, plan: SyncAction[], commit: string): AppliedPlan {
  let updated = lock;
  const backups: KeptBackup[] = [];
  for (const action of plan) {
    if (action.kind === 'install' || action.kind === 'update') updated = withInstallation(updated, reinstall(context, action.tool, action.skill, commit));
    if (action.kind === 'retier') updated = withInstallation(updated, retiered(lock, action));
    if (action.kind !== 'remove-revoked') continue;
    const kept = removeRevoked(context, action);
    if (kept !== null) backups.push(kept);
    updated = withoutInstallation(updated, action.name, action.tool);
  }
  return { lock: updated, backups };
}

// The backup is taken first and the folder removed after, so a failure never loses the person's edits.
function removeRevoked(context: CommandContext, action: Extract<SyncAction, { kind: 'remove-revoked' }>): KeptBackup | null {
  const target = targetForTool(context, action.tool);
  if (!target) throw new Error(`No target for tool "${action.tool}"; expected one of the selected tools.`);
  const folder = skillFolderOf(context, target, action.name);
  const path = action.backup ? backupInstalledSkill(folder, backupRootOf(context), context.now) : null;
  removeInstalledSkill(target, context.scope, context.projectRoot, action.name);
  return path === null ? null : { name: action.name, tool: action.tool, path };
}

function reinstall(context: CommandContext, tool: SyncAction['tool'], skill: CatalogSkill, commit: string): Installation {
  const target = targetForTool(context, tool);
  if (!target) throw new Error(`No target for tool "${tool}"; expected one of the selected tools.`);
  return installSkill({ skill, target, scope: context.scope, projectRoot: context.projectRoot, library: context.libraryUrl, commit, now: context.now });
}

// Only tier and area move: the files are identical, so revision and commit stay as recorded.
function retiered(lock: InstallLock, action: Extract<SyncAction, { kind: 'retier' }>): Installation {
  const current = lock.installations.find((entry) => entry.name === action.name && entry.tool === action.tool);
  if (!current) throw new Error(`Cannot retier "${action.name}" (${action.tool}): it is not in the lockfile.`);
  return { ...current, tier: action.skill.tier, area: action.skill.area };
}

const CHANGING_KINDS: SyncAction['kind'][] = ['install', 'update', 'retier', 'remove-revoked'];

function summaryLine(report: SyncReport): string {
  const changing = report.actions.filter((action) => CHANGING_KINDS.includes(action.kind)).length;
  const others = report.actions.length - changing;
  if (report.dryRun) return `dry run: ${changing} change(s) would be made, ${others} other note(s); nothing was changed.`;
  return `synced: ${changing} change(s) made, ${others} other note(s).`;
}

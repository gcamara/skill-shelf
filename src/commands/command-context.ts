import { join } from 'node:path';
import type { AgentTarget, CatalogSkill, Clock, InstallLock, LibrarySettings, LibrarySource, PluginHost, Scope, SyncAction, ToolId } from '../contracts.ts';
import { readLibrarySettings } from '../library/library-settings.ts';
import { readCatalog } from '../library/skill-catalog.ts';
import { installableSkills } from '../library/skill-name.ts';
import { findInstallation, lockFilePath } from '../install/install-lock.ts';
import { buildSyncSlots } from '../install/sync-slots.ts';
import { planSync } from '../install/sync-planner.ts';

/** Everything a command needs, passed in so tests can swap each piece. */
export interface CommandContext {
  library: LibrarySource;
  libraryUrl: string;
  ref: string;
  targets: AgentTarget[];
  scope: Scope;
  projectRoot: string;
  homeDirectory: string;
  /** One per Tool that can take the Mandatory Set plugin; empty when none is wired. */
  pluginHosts: PluginHost[];
  now: Clock;
  print: (line: string) => void;
}

/** The fetched Library: where it is, which commit, and the Skills found in it. */
export interface OpenedLibrary {
  commit: string;
  skills: CatalogSkill[];
  /** `shelf.yml` of the fetched Library. */
  settings: LibrarySettings;
}

/**
 * Fetches the Library and reads its catalog. Skills with no usable SKILL.md are
 * absent from the catalog (`check` reports why); Skills whose Name is unsafe as
 * a folder name are dropped here with one printed line each, so no command can
 * install them.
 *
 * @example const { skills, commit, settings } = await openLibrary(context)
 */
export async function openLibrary(context: CommandContext): Promise<OpenedLibrary> {
  const checkout = await context.library.fetch(context.libraryUrl, context.ref);
  const { installable, rejected } = installableSkills(readCatalog(checkout.path).skills);
  for (const { skill, reason } of rejected) context.print(`ignored ${skill.relativePath}: ${reason}`);
  return { commit: checkout.commit, skills: installable, settings: readLibrarySettings(checkout.path) };
}

/**
 * `~/.skill-shelf`: where the lockfile, cache, backups, Mandatory Set marketplace and its state live.
 *
 * @example shelfHomeOf(context) // '/home/ana/.skill-shelf'
 */
export function shelfHomeOf(context: CommandContext): string {
  return join(context.homeDirectory, '.skill-shelf');
}

/**
 * @example lockFileOf(context) // '/home/ana/.skill-shelf/lock.json' in User Scope
 */
export function lockFileOf(context: CommandContext): string {
  return lockFilePath(context.scope, context.projectRoot, context.homeDirectory);
}

/**
 * @example targetForTool(context, 'codex')?.label // 'Codex'
 */
export function targetForTool(context: CommandContext, tool: ToolId): AgentTarget | undefined {
  return context.targets.find((target) => target.tool === tool);
}

/**
 * The folder a Skill occupies inside one Target.
 *
 * @example skillFolderOf(context, target, 'tdd') // '/home/ana/.claude/skills/tdd'
 */
export function skillFolderOf(context: CommandContext, target: AgentTarget, name: string): string {
  return join(target.skillsDirectory(context.scope, context.projectRoot), name);
}

/**
 * Sync's plan for the current machine; shared by `sync` (which applies it) and
 * `status` (which only shows it) so the two can never disagree.
 *
 * @example const plan = planForMachine(context, skills, readInstallLock(lockFileOf(context)), revokedNames)
 */
export function planForMachine(context: CommandContext, skills: CatalogSkill[], lock: InstallLock, revokedNames: string[]): SyncAction[] {
  const slots = buildSyncSlots({ catalog: skills, lock, targets: context.targets, scope: context.scope, projectRoot: context.projectRoot, revokedNames });
  const plan = planSync(slots);
  if (context.scope === 'user') return plan;
  // Always-on means "on every machine", which User Scope already covers; a
  // repository only gets the Skills someone added to it.
  return plan.filter((action) => action.kind !== 'install' || findInstallation(lock, action.name, action.tool) !== null);
}

/**
 * One printable line for an action. `backupRoot` is where a Local Edit of a revoked Skill is kept.
 *
 * @example describeAction({ kind: 'install', name: 'tdd', tool: 'codex', skill }, backupRoot) // 'install tdd (codex)'
 */
export function describeAction(action: SyncAction, backupRoot: string): string {
  const label = `${action.name} (${action.tool})`;
  const notes: Record<SyncAction['kind'], string> = {
    install: `install ${label}`,
    update: `update ${label}`,
    retier: `retier ${label}: tier or area changed, files unchanged`,
    'skip-local-edit': `skip ${label}: edited locally, left untouched`,
    'skip-foreign': `skip ${label}: a skill of that name not installed by skill-shelf already exists`,
    'report-retired': `retired ${label}: gone from the Library, still installed; remove it with "skill-shelf remove ${action.name}"`,
    'remove-revoked': describeRevocation(action, label, backupRoot),
  };
  return notes[action.kind];
}

function describeRevocation(action: SyncAction, label: string, backupRoot: string): string {
  const kept = action.kind === 'remove-revoked' && action.backup ? `; edited copy kept in ${backupRoot}` : '';
  return `remove ${label}: revoked by the Library${kept}`;
}

/**
 * Where copies of revoked Skills that were Local Edits are moved to.
 *
 * @example backupRootOf(context) // '/home/ana/.skill-shelf/backup'
 */
export function backupRootOf(context: CommandContext): string {
  return join(shelfHomeOf(context), 'backup');
}

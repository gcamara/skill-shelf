// Imported from the contract itself, with its extension, so the desktop tests can load this file.
import type { CatalogEntry, SignedInPerson, ToolStatus } from '../../../../shared/desktop-bridge.ts';

/**
 * Where a Skill sits in the Library, as its folder path.
 *
 * @example libraryPathOf(entry) // 'skills/domain/web/check-accessibility'
 */
export function libraryPathOf(entry: CatalogEntry): string {
  const tierFolder = entry.tier === 'domain' ? `domain/${entry.area ?? ''}` : entry.tier;
  return `skills/${tierFolder}/${entry.name}`;
}

/**
 * One line for "what this machine has of it".
 *
 * @example machineStateOf(entry) // 'Installed, edited'
 */
export function machineStateOf(entry: CatalogEntry): string {
  if (entry.mandatory) return 'Mandatory';
  if (entry.installedIn.length === 0) return 'Not installed';
  return entry.localEdit ? 'Installed, edited' : 'Installed';
}

/**
 * The same, for one Tool.
 *
 * @example toolStateOf(entry, tool) // 'Not installed'
 */
export function toolStateOf(entry: CatalogEntry, tool: ToolStatus): string {
  if (!tool.detected) return 'Tool not found on this machine';
  if (entry.mandatory) return tool.mandatory.includes(entry.name) ? 'In the Mandatory Set' : 'Mandatory, arrives on the next Sync';
  return entry.installedIn.includes(tool.tool) ? 'Installed' : 'Not installed';
}

/** The class of the status dot beside a Skill's name. */
export function dotClassOf(entry: CatalogEntry): string {
  if (entry.localEdit) return 'dot edited';
  return entry.mandatory || entry.installedIn.length > 0 ? 'dot here' : 'dot';
}

/**
 * @example ownersLineOf(entry) // '@gcamara (you)'
 */
export function ownersLineOf(entry: CatalogEntry): string {
  const owners = entry.owners.length > 0 ? entry.owners.join(', ') : 'No Owner set';
  return entry.ownedByMe ? `${owners} (you)` : owners;
}

/**
 * Whether this person may propose changes to a Skill: its Owner, or a Maintainer. Nobody signed
 * in manages nothing. GitHub still decides at the pull request; this only hides dead buttons.
 *
 * @example mayManageSkill(entry, { handle: '@ana', avatarUrl: '', isMaintainer: true }) // true
 */
export function mayManageSkill(entry: CatalogEntry, person: SignedInPerson | null): boolean {
  if (person === null) return false;
  return entry.ownedByMe || person.isMaintainer;
}

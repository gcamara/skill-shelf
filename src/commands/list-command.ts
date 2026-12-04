import type { CatalogSkill } from '../contracts.ts';
import { readInstallLock } from '../install/install-lock.ts';
import { lockFileOf, openLibrary } from './command-context.ts';
import type { CommandContext } from './command-context.ts';

const MAX_DESCRIPTION = 80;

/**
 * Prints every Skill grouped by Tier, then Area; installed ones are marked.
 *
 * @example await listCommand(context, [])
 */
export async function listCommand(context: CommandContext, _args: string[]): Promise<number> {
  const { skills } = await openLibrary(context);
  const installed = new Set(readInstallLock(lockFileOf(context)).installations.map((entry) => entry.name));
  for (const [heading, group] of groupSkills(skills)) {
    context.print(heading);
    for (const skill of group) context.print(skillLine(skill, installed.has(skill.name)));
  }
  if (skills.length === 0) context.print('The Library has no skills.');
  return 0;
}

function groupSkills(skills: CatalogSkill[]): Map<string, CatalogSkill[]> {
  const groups = new Map<string, CatalogSkill[]>();
  const ordered = [...skills].sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.name.localeCompare(b.name));
  for (const skill of ordered) groups.set(headingOf(skill), [...(groups.get(headingOf(skill)) ?? []), skill]);
  return groups;
}

const TIER_LABEL: Record<CatalogSkill['tier'], string> = { 'always-on': 'Always-on', core: 'Core', domain: 'Domain' };
const TIER_RANK: Record<CatalogSkill['tier'], number> = { 'always-on': 1, core: 2, domain: 3 };

function headingOf(skill: CatalogSkill): string {
  return skill.area === null ? TIER_LABEL[skill.tier] : `${TIER_LABEL[skill.tier]} / ${skill.area}`;
}

// Trust order first (Always-on, Core, Domain), then Area alphabetically.
function sortKey(skill: CatalogSkill): string {
  return `${TIER_RANK[skill.tier]} ${skill.area ?? ''}`;
}

// Always-on Skills reach the machine through the Mandatory Set, never as copies, so they get their own mark.
function markOf(skill: CatalogSkill, installed: boolean): string {
  if (skill.tier === 'always-on') return '[mandatory]';
  return installed ? '[installed]' : '           ';
}

function skillLine(skill: CatalogSkill, installed: boolean): string {
  const firstLine = skill.description.split('\n')[0] ?? '';
  const cut = firstLine.length > MAX_DESCRIPTION ? `${firstLine.slice(0, MAX_DESCRIPTION - 3)}...` : firstLine;
  return `  ${markOf(skill, installed)} ${skill.name}  ${cut}`;
}

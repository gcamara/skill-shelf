import type { CatalogSkill } from '../../../src/contracts.ts';
import type { ProposedChange, SignedInPerson } from '../../shared/desktop-bridge.ts';
import { isOwnerHandle } from '../catalog/catalog-view.ts';

/**
 * Defence in depth: the app refuses what the person may not do before GitHub
 * would. GitHub stays the real gate, so a team Owner it cannot resolve here
 * is still refused by this check, not let through.
 *
 * @example assertMayPropose(change, person, skill, ['@ana']) // throws when person is neither Owner nor Maintainer
 */
export function assertMayPropose(change: ProposedChange, person: SignedInPerson | null, skill: CatalogSkill, owners: string[]): void {
  if (person === null) throw new Error(`Cannot ${change.kind} "${change.name}": not signed in; expected a signed-in GitHub account.`);
  if (person.isMaintainer || isOwnerHandle(owners, person.handle)) return;
  const who = owners.length > 0 ? owners.join(', ') : 'nobody listed in CODEOWNERS';
  throw new Error(`${person.handle} may not ${change.kind} "${skill.name}": only its Owner (${who}) or a Maintainer may.`);
}

/**
 * A change that cannot make sense for the Skill's current Tier is refused with
 * the Tier it found, before any GitHub call.
 *
 * @example assertChangeFitsTier({ kind: 'promote', name: 'tdd' }, skill) // throws for an Always-on Skill
 */
export function assertChangeFitsTier(change: ProposedChange, skill: CatalogSkill): void {
  if (change.kind === 'promote' && skill.tier === 'always-on') {
    throw new Error(`Cannot promote "${skill.name}": it is already Always-on; expected a Core or Domain Skill.`);
  }
  if (change.kind !== 'demote') return;
  if (skill.tier === 'domain') throw new Error(`Cannot demote "${skill.name}": it is already in Domain; expected an Always-on or Core Skill.`);
  if (skill.tier === 'core' && !hasArea(change.area)) {
    throw new Error(`Cannot demote "${skill.name}" to Domain without an Area; found ${JSON.stringify(change.area)}, expected a folder name such as "web".`);
  }
}

function hasArea(area: string | null): area is string {
  return area !== null && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(area);
}

/**
 * @example assertMayInstall(skill, new Map([["leaky", "prints tokens"]])) // throws for Always-on or revoked
 */
export function assertMayInstall(skill: CatalogSkill, revokedReasons: Map<string, string>): void {
  if (skill.tier === 'always-on') {
    throw new Error(`"${skill.name}" is part of the Mandatory Set; it arrives with every Sync and cannot be installed by hand.`);
  }
  const reason = revokedReasons.get(skill.name);
  if (reason !== undefined) throw new Error(`"${skill.name}" was revoked and cannot be installed: ${reason}`);
}

/**
 * @example assertMayRemove(skill) // throws for Always-on
 */
export function assertMayRemove(skill: CatalogSkill): void {
  if (skill.tier !== 'always-on') return;
  throw new Error(`"${skill.name}" is part of the Mandatory Set; it cannot be removed here.`);
}

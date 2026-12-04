import type { InstallLock, ToolId } from '../../../src/contracts.ts';
import type { CatalogEntry, SignedInPerson } from '../../shared/desktop-bridge.ts';
import type { LibrarySnapshot, MachineState } from '../ports.ts';

/** True when `handle` is listed among `owners`, ignoring case as GitHub does. */
export function isOwnerHandle(owners: string[], handle: string): boolean {
  return owners.some((owner) => owner.toLowerCase() === handle.toLowerCase());
}

/**
 * The Skills a revoked Name list removes from the catalogue's install path.
 *
 * @example revokedNames(snapshot).has('leaky')
 */
export function revokedNames(snapshot: LibrarySnapshot): Set<string> {
  return new Set(snapshot.settings.revoked.map((item) => item.name));
}

/**
 * Joins the Library, this machine and the signed-in person into one row per
 * Skill. Revoked Skills are left out: a Revocation withdraws them from view.
 *
 * @example buildCatalog({ snapshot, lock, person, machine })[0]?.installedIn // ['claude-code']
 */
export function buildCatalog(input: { snapshot: LibrarySnapshot; lock: InstallLock; person: SignedInPerson | null; machine: MachineState }): CatalogEntry[] {
  const revoked = revokedNames(input.snapshot);
  return input.snapshot.skills
    .filter((skill) => !revoked.has(skill.name))
    .map((skill) => entryFor(skill.name, input));
}

function entryFor(name: string, input: { snapshot: LibrarySnapshot; lock: InstallLock; person: SignedInPerson | null; machine: MachineState }): CatalogEntry {
  const skill = input.snapshot.skills.find((candidate) => candidate.name === name);
  if (skill === undefined) throw new Error(`Skill "${name}" is not in the fetched Library; expected one of its catalogue names.`);
  const owners = input.snapshot.ownersByName[name] ?? [];
  const copies = input.lock.installations.filter((entry) => entry.name === name);
  const mandatory = skill.tier === 'always-on';
  return {
    name,
    tier: skill.tier,
    area: skill.area,
    description: skill.description,
    owners,
    installedIn: installedTools(copies.map((copy) => copy.tool), mandatory, input.machine),
    mandatory,
    localEdit: copies.some((copy) => input.machine.isEdited(copy)),
    ownedByMe: input.person !== null && isOwnerHandle(owners, input.person.handle),
  };
}

// The Mandatory Set reaches every detected Tool, with no lockfile entry.
function installedTools(copyTools: ToolId[], mandatory: boolean, machine: MachineState): ToolId[] {
  const detected = mandatory ? machine.tools().filter((tool) => tool.detected).map((tool) => tool.tool) : [];
  return [...new Set([...copyTools, ...detected])].sort();
}

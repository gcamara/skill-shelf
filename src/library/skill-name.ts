import type { CatalogSkill } from '../contracts.ts';

/** Lower-case words joined by single hyphens. Doubles as the guard that keeps a Name from being a path. */
export const SKILL_NAME_PATTERN: RegExp = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * True when a Name is safe to use as a folder name inside a Tool's skills directory.
 *
 * @example isValidSkillName('open-pull-request') // true; '../../escape' → false
 */
export function isValidSkillName(name: string): boolean {
  return SKILL_NAME_PATTERN.test(name);
}

export interface RejectedSkill {
  skill: CatalogSkill;
  reason: string;
}

export interface InstallableSkills {
  installable: CatalogSkill[];
  rejected: RejectedSkill[];
}

/**
 * Splits a catalog into the Skills the installer may place on a machine and the
 * ones it must refuse. The Check enforces the same rules on the default
 * Library, but `--library` can point anywhere, and the Name becomes a folder
 * name on disk.
 *
 * @example installableSkills(readCatalog(root).skills).rejected.map((entry) => entry.reason)
 */
export function installableSkills(skills: CatalogSkill[]): InstallableSkills {
  const rejected: RejectedSkill[] = [];
  const installable = skills.filter((skill) => {
    const reason = rejectionReason(skill, skills);
    if (reason !== null) rejected.push({ skill, reason });
    return reason === null;
  });
  return { installable, rejected };
}

function rejectionReason(skill: CatalogSkill, all: CatalogSkill[]): string | null {
  if (!isValidSkillName(skill.name)) return `name "${skill.name}" must match ${SKILL_NAME_PATTERN.source}`;
  const folder = skill.relativePath.split('/').at(-1);
  if (folder !== skill.name) return `name "${skill.name}" must equal its folder name "${folder}"`;
  const twins = all.filter((other) => other.name === skill.name);
  if (twins.length > 1) return `name "${skill.name}" is used by ${twins.length} Skills; expected it to be unique`;
  return null;
}

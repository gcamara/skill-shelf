import type { CheckViolation } from '../contracts.ts';
import { readCatalog } from '../library/skill-catalog.ts';
import {
  checkCodeowners,
  checkDescriptionLength,
  checkFolderSize,
  checkNameFormat,
  checkNameMatchesFolder,
  checkNameUnique,
  checkNoSecrets,
  checkSkillMdLength,
  checkSkillOwners,
} from './check-rules.ts';

/**
 * The Check: runs every rule over the whole Library and returns every
 * violation, never stopping at the first.
 *
 * @example checkLibrary('.').map((violation) => violation.message)
 */
export function checkLibrary(libraryRoot: string): CheckViolation[] {
  const { skills, violations } = readCatalog(libraryRoot);
  return [
    ...violations,
    ...checkNameFormat(skills),
    ...checkNameMatchesFolder(skills),
    ...checkNameUnique(skills),
    ...checkDescriptionLength(skills),
    ...checkSkillMdLength(skills),
    ...checkFolderSize(skills),
    ...checkNoSecrets(libraryRoot),
    ...checkCodeowners(libraryRoot),
    ...checkSkillOwners(libraryRoot),
  ];
}

import type { CatalogSkill, CheckViolation } from '../../../src/contracts.ts';
import { checkDescriptionLength, checkNameFormat, checkNameMatchesFolder, MAX_SKILL_MD_LINES } from '../../../src/check/check-rules.ts';
import { findSecrets } from '../../../src/check/secret-patterns.ts';
import { makeViolation } from '../../../src/library/skill-catalog.ts';
import { readSkillFrontMatter } from '../../../src/library/skill-front-matter.ts';

/**
 * The Library Check rules that concern a single SKILL.md, run on new text
 * before a pull request is opened. Name, folder match and description rules
 * come straight from the Check; the length and secret rules read files there,
 * so they are re-applied here to the text with the Check's own constants.
 *
 * @example checkSkillMarkdown(skill, text).map((violation) => violation.rule) // ['description-length']
 */
export function checkSkillMarkdown(skill: CatalogSkill, text: string): CheckViolation[] {
  const front = readSkillFrontMatter(text);
  const path = `${skill.relativePath}/SKILL.md`;
  if (front.problems.length > 0) return [makeViolation('front-matter', path, front.problems.join('; '))];
  const missing = [front.name === null ? 'name' : '', front.description === null ? 'description' : ''].filter(Boolean);
  if (missing.length > 0) {
    return [makeViolation('name-description-required', path, `front matter is missing or has empty ${missing.join(' and ')}; expected non-empty text`)];
  }
  const edited: CatalogSkill = { ...skill, name: front.name ?? '', description: front.description ?? '' };
  return [...checkNameFormat([edited]), ...checkNameMatchesFolder([edited]), ...checkDescriptionLength([edited]), ...lengthAndSecrets(path, text, front.lineCount)];
}

function lengthAndSecrets(path: string, text: string, lineCount: number): CheckViolation[] {
  const length = lineCount > MAX_SKILL_MD_LINES ? [makeViolation('skill-md-length', path, `SKILL.md has ${lineCount} lines; expected at most ${MAX_SKILL_MD_LINES}`)] : [];
  const secrets = findSecrets(text).map((label) => makeViolation('no-secrets', path, `file matches the pattern "${label}"; expected no secrets in a public Library`));
  return [...length, ...secrets];
}

/** Raised when the Check fails on a proposed edit; `violations` carries every rule that failed. */
export class CheckFailedError extends Error {
  readonly violations: CheckViolation[];

  constructor(violations: CheckViolation[]) {
    const lines = violations.map((violation) => `${violation.rule} (${violation.path}): ${violation.message}`);
    super(`The Check failed with ${violations.length} violation(s): ${lines.join(' | ')}`);
    this.name = 'CheckFailedError';
    this.violations = violations;
  }
}

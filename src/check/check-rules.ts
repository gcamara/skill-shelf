import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { CatalogSkill, CheckViolation } from '../contracts.ts';
import { ownersOf, readCodeownersLines } from '../library/item-owners.ts';
import { makeViolation } from '../library/skill-catalog.ts';
import { readSkillFrontMatter } from '../library/skill-front-matter.ts';
import { SKILL_NAME_PATTERN } from '../library/skill-name.ts';
import { findSecrets } from './secret-patterns.ts';

// One definition, shared with the installer's own guard.
export const NAME_PATTERN: RegExp = SKILL_NAME_PATTERN;
export const MAX_DESCRIPTION_CHARS = 1024;
export const MAX_SKILL_MD_LINES = 500;
export const MAX_FOLDER_BYTES = 1_048_576;

interface SkillFile {
  /** Path relative to the Skill folder, POSIX. */
  relativePath: string;
  absolutePath: string;
  bytes: number;
}

function folderName(skill: CatalogSkill): string {
  return skill.relativePath.split('/').at(-1) ?? '';
}

function listSkillFiles(skill: CatalogSkill): SkillFile[] {
  const entries = readdirSync(skill.absolutePath, { withFileTypes: true, recursive: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const absolutePath = join(entry.parentPath, entry.name);
      const relativePath = relative(skill.absolutePath, absolutePath).split(sep).join('/');
      return { relativePath, absolutePath, bytes: statSync(absolutePath).size };
    });
}

/** Rule: the name matches ^[a-z0-9]+(-[a-z0-9]+)*$ . */
export function checkNameFormat(skills: CatalogSkill[]): CheckViolation[] {
  return skills
    .filter((skill) => !NAME_PATTERN.test(skill.name))
    .map((skill) =>
      makeViolation('name-format', skill.relativePath, `name "${skill.name}" must match ${NAME_PATTERN.source}`),
    );
}

/** Rule: the name equals the folder name. */
export function checkNameMatchesFolder(skills: CatalogSkill[]): CheckViolation[] {
  return skills
    .filter((skill) => skill.name !== folderName(skill))
    .map((skill) =>
      makeViolation('name-matches-folder', skill.relativePath, `name "${skill.name}" must equal the folder name "${folderName(skill)}"`),
    );
}

/** Rule: a name is used by one Skill across all Tiers. */
export function checkNameUnique(skills: CatalogSkill[]): CheckViolation[] {
  return skills.flatMap((skill) => {
    const others = skills.filter((other) => other !== skill && other.name === skill.name);
    if (others.length === 0) return [];
    const where = others.map((other) => other.relativePath).join(', ');
    return [makeViolation('name-unique', skill.relativePath, `name "${skill.name}" is also used by ${where}; expected a name used once in the Library`)];
  });
}

/** Rule: the description is at most 1,024 characters. */
export function checkDescriptionLength(skills: CatalogSkill[]): CheckViolation[] {
  return skills
    .filter((skill) => skill.description.length > MAX_DESCRIPTION_CHARS)
    .map((skill) =>
      makeViolation('description-length', skill.relativePath, `description has ${skill.description.length} characters; expected at most ${MAX_DESCRIPTION_CHARS}`),
    );
}

/** Rule: SKILL.md is at most 500 lines. */
export function checkSkillMdLength(skills: CatalogSkill[]): CheckViolation[] {
  return skills.flatMap((skill) => {
    const text = readFileSync(join(skill.absolutePath, 'SKILL.md'), 'utf8');
    const lineCount = readSkillFrontMatter(text).lineCount;
    if (lineCount <= MAX_SKILL_MD_LINES) return [];
    return [makeViolation('skill-md-length', `${skill.relativePath}/SKILL.md`, `SKILL.md has ${lineCount} lines; expected at most ${MAX_SKILL_MD_LINES}`)];
  });
}

/** Rule: a Skill folder is at most 1 MB. */
export function checkFolderSize(skills: CatalogSkill[]): CheckViolation[] {
  return skills.flatMap((skill) => {
    const total = listSkillFiles(skill).reduce((sum, file) => sum + file.bytes, 0);
    if (total <= MAX_FOLDER_BYTES) return [];
    return [makeViolation('folder-size', skill.relativePath, `folder is ${total} bytes; expected at most ${MAX_FOLDER_BYTES}`)];
  });
}

/**
 * Rule: no file under `skills/` matches a secret pattern. Reports the pattern
 * label, never the secret. Scans the whole tree, not only valid Skills: a
 * folder with a broken SKILL.md is still published once merged.
 *
 * @example checkNoSecrets('.').map((violation) => violation.path)
 */
export function checkNoSecrets(libraryRoot: string): CheckViolation[] {
  const skillsRoot = join(libraryRoot, 'skills');
  if (!existsSync(skillsRoot)) return [];
  return readdirSync(skillsRoot, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    // A file over the folder limit is already a violation; reading it would only cost time.
    .filter((file) => statSync(file).size <= MAX_FOLDER_BYTES)
    .flatMap((file) => secretViolationsIn(libraryRoot, file));
}

function secretViolationsIn(libraryRoot: string, file: string): CheckViolation[] {
  const path = relative(libraryRoot, file).split(sep).join('/');
  return findSecrets(readFileSync(file, 'utf8')).map((label) =>
    makeViolation('no-secrets', path, `file matches the pattern "${label}"; expected no secrets in a public Library`),
  );
}

/** Rule: every `skills/domain/<area>/` has a CODEOWNERS entry. */
export function checkCodeowners(libraryRoot: string): CheckViolation[] {
  const domainRoot = join(libraryRoot, 'skills', 'domain');
  if (!existsSync(domainRoot)) return [];
  const areas = readdirSync(domainRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name);
  const patterns = readCodeownersLines(libraryRoot).map((line) => line.pattern);
  return areas
    .filter((area) => !patterns.some((pattern) => patternCoversArea(pattern, area)))
    .map((area) => {
      const source = patterns.length === 0 ? '.github/CODEOWNERS is missing or empty' : `no pattern in .github/CODEOWNERS covers it`;
      return makeViolation('codeowners', `skills/domain/${area}`, `Area "${area}" has no CODEOWNERS entry (${source}); expected a line starting with /skills/domain/${area}/`);
    });
}

/**
 * Rule: every Skill folder has its own CODEOWNERS line naming exactly that
 * folder, with at least one owner. Tier-wide and Area-wide lines name
 * Reviewers and do not count. Walks folders, not the catalog, so a Skill with
 * a broken SKILL.md still needs an Owner.
 *
 * @example checkSkillOwners('.').map((violation) => violation.path)
 */
export function checkSkillOwners(libraryRoot: string): CheckViolation[] {
  return listSkillFolders(libraryRoot)
    .filter((path) => ownersOf(libraryRoot, path).length === 0)
    .map((path) => {
      const name = path.split('/').at(-1) ?? '';
      return makeViolation('skill-owner', path, `Skill "${name}" has no Owner; expected a line \`/${path}/ @handle\` in .github/CODEOWNERS`);
    });
}

function listSkillFolders(libraryRoot: string): string[] {
  const flat = ['always-on', 'core'].flatMap((tier) => subfolders(libraryRoot, `skills/${tier}`));
  const areas = subfolders(libraryRoot, 'skills/domain');
  return [...flat, ...areas.flatMap((area) => subfolders(libraryRoot, area))].sort();
}

// Same dotfile rule as the catalog walk: .gitkeep and friends are plumbing.
function subfolders(libraryRoot: string, folder: string): string[] {
  const absolute = join(libraryRoot, folder);
  if (!existsSync(absolute)) return [];
  return readdirSync(absolute, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => `${folder}/${entry.name}`);
}

function patternCoversArea(pattern: string, area: string): boolean {
  const bare = pattern.replace(/^\//, '');
  if (bare === '*' || bare === '**') return true;
  const folder = bare.replace(/\/(\*\*|\*)?$/, '');
  return folder === 'skills' || folder === 'skills/domain' || folder === `skills/domain/${area}`;
}

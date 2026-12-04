import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { join } from 'node:path';
import type { CatalogSkill, CheckViolation, Tier } from '../contracts.ts';
import { folderRevision } from '../install/folder-revision.ts';
import { readSkillFrontMatter } from './skill-front-matter.ts';

export interface CatalogResult {
  skills: CatalogSkill[];
  violations: CheckViolation[];
}

interface Walk {
  libraryRoot: string;
  result: CatalogResult;
}

const TIERS: readonly Tier[] = ['always-on', 'core', 'domain'];

export function makeViolation(rule: string, path: string, message: string): CheckViolation {
  return { rule, path, message };
}

/**
 * Walks `<libraryRoot>/skills` and returns every Skill that can be installed,
 * plus a violation for each folder or file that sits where a Skill should be
 * but is not one.
 *
 * @example readCatalog('/cache/lib').skills.map((skill) => skill.name)
 */
export function readCatalog(libraryRoot: string): CatalogResult {
  const walk: Walk = { libraryRoot, result: { skills: [], violations: [] } };
  if (!isDirectory(join(libraryRoot, 'skills'))) {
    walk.result.violations.push(
      makeViolation('skills-folder', 'skills', 'folder "skills" not found in the Library; expected skills/{always-on,core,domain}'),
    );
    return walk.result;
  }
  for (const entry of listEntries(join(libraryRoot, 'skills'))) walkTierEntry(walk, entry);
  walk.result.skills.sort((a, b) => a.name.localeCompare(b.name));
  return walk.result;
}

function walkTierEntry(walk: Walk, entry: Dirent): void {
  const tier = TIERS.find((candidate) => candidate === entry.name);
  const path = `skills/${entry.name}`;
  if (!tier || !entry.isDirectory()) {
    const found = entry.isDirectory() ? 'folder' : 'file';
    walk.result.violations.push(
      makeViolation('skill-location', path, `${found} "${entry.name}" is not a Tier; expected always-on, core or domain`),
    );
    return;
  }
  if (tier === 'domain') return walkAreas(walk);
  collectSkills(walk, path, tier, null);
}

function walkAreas(walk: Walk): void {
  for (const entry of listEntries(join(walk.libraryRoot, 'skills/domain'))) {
    const path = `skills/domain/${entry.name}`;
    if (entry.isDirectory()) collectSkills(walk, path, 'domain', entry.name);
    else walk.result.violations.push(misplacedFile(path, 'an Area folder'));
  }
}

function collectSkills(walk: Walk, folderPath: string, tier: Tier, area: string | null): void {
  for (const entry of listEntries(join(walk.libraryRoot, folderPath))) {
    const path = `${folderPath}/${entry.name}`;
    if (entry.isDirectory()) readSkillFolder(walk, path, tier, area);
    else walk.result.violations.push(misplacedFile(path, 'a Skill folder'));
  }
}

function misplacedFile(path: string, expected: string): CheckViolation {
  return makeViolation('skill-location', path, `file "${path}" is not allowed here; expected ${expected}`);
}

function readSkillFolder(walk: Walk, path: string, tier: Tier, area: string | null): void {
  const absolutePath = join(walk.libraryRoot, path);
  const skillMdPath = join(absolutePath, 'SKILL.md');
  if (!existsSync(skillMdPath)) {
    walk.result.violations.push(makeViolation('skill-md-required', path, `no SKILL.md in "${path}"; expected ${path}/SKILL.md`));
    return;
  }
  const front = readSkillFrontMatter(readFileSync(skillMdPath, 'utf8'));
  const missing = [front.name === null ? 'name' : '', front.description === null ? 'description' : ''].filter(Boolean);
  if (front.problems.length > 0) {
    walk.result.violations.push(makeViolation('front-matter', `${path}/SKILL.md`, front.problems.join('; ')));
  } else if (missing.length > 0) {
    walk.result.violations.push(
      makeViolation('name-description-required', `${path}/SKILL.md`, `front matter is missing or has empty ${missing.join(' and ')}; expected non-empty text`),
    );
  } else {
    walk.result.skills.push({
      name: front.name as string,
      tier,
      area,
      description: front.description as string,
      relativePath: path,
      absolutePath,
      revision: folderRevision(absolutePath),
    });
  }
}

// Dotfiles (.gitkeep and friends) are repository plumbing, not Library content.
function listEntries(folder: string): Dirent[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function isDirectory(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

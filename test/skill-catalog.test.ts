import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { readCatalog } from '../src/library/skill-catalog.ts';

let root = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shelf-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function put(relativePath: string, content: string): void {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function skillMd(name: string): string {
  return `---\nname: ${name}\ndescription: Does ${name}\n---\nBody\n`;
}

test('finds Skills in all three Tiers, sorted by name', () => {
  put('skills/core/zeta/SKILL.md', skillMd('zeta'));
  put('skills/always-on/alpha/SKILL.md', skillMd('alpha'));
  put('skills/domain/web/mid/SKILL.md', skillMd('mid'));
  const { skills, violations } = readCatalog(root);
  assert.deepEqual(violations, []);
  assert.deepEqual(skills.map((s) => [s.name, s.tier, s.area, s.relativePath]), [
    ['alpha', 'always-on', null, 'skills/always-on/alpha'],
    ['mid', 'domain', 'web', 'skills/domain/web/mid'],
    ['zeta', 'core', null, 'skills/core/zeta'],
  ]);
  assert.match(skills[0]?.revision ?? '', /^[0-9a-f]{64}$/);
});

test('ignores dotfiles', () => {
  put('skills/core/.gitkeep', '');
  put('skills/domain/.gitkeep', '');
  assert.deepEqual(readCatalog(root), { skills: [], violations: [] });
});

test('a missing skills folder is one violation', () => {
  const result = readCatalog(root);
  assert.equal(result.skills.length, 0);
  assert.equal(result.violations.length, 1);
  assert.equal(result.violations[0]?.path, 'skills');
});

test('a Skill without SKILL.md is a violation', () => {
  put('skills/core/empty/notes.txt', 'x');
  const { skills, violations } = readCatalog(root);
  assert.equal(skills.length, 0);
  assert.equal(violations[0]?.rule, 'skill-md-required');
  assert.equal(violations[0]?.path, 'skills/core/empty');
});

test('bad front matter and missing fields are violations', () => {
  put('skills/core/nofence/SKILL.md', 'no front matter');
  put('skills/core/nodesc/SKILL.md', '---\nname: nodesc\n---\n');
  const { skills, violations } = readCatalog(root);
  assert.equal(skills.length, 0);
  assert.deepEqual(violations.map((v) => v.rule).sort(), ['front-matter', 'name-description-required']);
  assert.match(violations.find((v) => v.rule === 'name-description-required')?.message ?? '', /description/);
});

test('files and folders at the wrong depth are violations', () => {
  put('skills/stray.md', 'x');
  put('skills/other/thing/SKILL.md', skillMd('thing'));
  put('skills/core/loose.md', 'x');
  put('skills/domain/loose.md', 'x');
  put('skills/domain/web/loose.md', 'x');
  const { skills, violations } = readCatalog(root);
  assert.equal(skills.length, 0);
  assert.deepEqual(violations.map((v) => v.path).sort(), [
    'skills/core/loose.md',
    'skills/domain/loose.md',
    'skills/domain/web/loose.md',
    'skills/other',
    'skills/stray.md',
  ]);
});

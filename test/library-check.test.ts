import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { checkLibrary } from '../src/check/library-check.ts';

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

function putSkill(folder: string, name: string, description = 'Does a thing', extraBody = ''): void {
  put(`${folder}/SKILL.md`, `---\nname: ${name}\ndescription: ${description}\n---\n${extraBody}`);
}

function rulesFound(): string[] {
  return checkLibrary(root).map((violation) => violation.rule).sort();
}

test('a valid Library has no violations', () => {
  putSkill('skills/core/good-one', 'good-one');
  putSkill('skills/domain/web/other', 'other');
  put('.github/CODEOWNERS', '/skills/domain/web/ @web-team\n/skills/core/good-one/ @ana\n/skills/domain/web/other/ @ana @web-team\n');
  assert.deepEqual(checkLibrary(root), []);
});

test('name format', () => {
  putSkill('skills/core/Fix_Bug', 'Fix_Bug');
  const found = checkLibrary(root).filter((v) => v.rule === 'name-format');
  assert.equal(found.length, 1);
  assert.match(found[0]?.message ?? '', /name "Fix_Bug" must match \^\[a-z0-9\]\+\(-\[a-z0-9\]\+\)\*\$/);
  putSkill('skills/core/ok-name', 'ok-name');
  assert.equal(checkLibrary(root).filter((v) => v.rule === 'name-format').length, 1);
});

test('name must equal the folder name', () => {
  putSkill('skills/core/folder-a', 'name-b');
  const found = checkLibrary(root).filter((v) => v.rule === 'name-matches-folder');
  assert.match(found[0]?.message ?? '', /name "name-b" must equal the folder name "folder-a"/);
  putSkill('skills/core/same', 'same');
  assert.equal(checkLibrary(root).filter((v) => v.rule === 'name-matches-folder').length, 1);
});

test('names are unique across Tiers', () => {
  putSkill('skills/core/twin', 'twin');
  putSkill('skills/domain/web/twin', 'twin');
  putSkill('skills/core/solo', 'solo');
  put('.github/CODEOWNERS', '*\n');
  const found = checkLibrary(root).filter((v) => v.rule === 'name-unique');
  assert.deepEqual(found.map((v) => v.path).sort(), ['skills/core/twin', 'skills/domain/web/twin']);
  assert.match(found[0]?.message ?? '', /name "twin" is also used by skills\//);
});

test('description length', () => {
  putSkill('skills/core/long', 'long', 'x'.repeat(1025));
  putSkill('skills/core/edge', 'edge', 'x'.repeat(1024));
  const found = checkLibrary(root).filter((v) => v.rule === 'description-length');
  assert.equal(found.length, 1);
  assert.match(found[0]?.message ?? '', /1025 characters; expected at most 1024/);
});

test('SKILL.md line count', () => {
  putSkill('skills/core/big', 'big', 'd', 'line\n'.repeat(500));
  putSkill('skills/core/fits', 'fits', 'd', 'line\n'.repeat(495));
  const found = checkLibrary(root).filter((v) => v.rule === 'skill-md-length');
  assert.equal(found.length, 1);
  assert.equal(found[0]?.path, 'skills/core/big/SKILL.md');
  assert.match(found[0]?.message ?? '', /504 lines; expected at most 500/);
});

test('folder size', () => {
  putSkill('skills/core/heavy', 'heavy');
  put('skills/core/heavy/assets/blob.bin', 'x'.repeat(1_048_577));
  putSkill('skills/core/light', 'light');
  const found = checkLibrary(root).filter((v) => v.rule === 'folder-size');
  assert.equal(found.length, 1);
  assert.equal(found[0]?.path, 'skills/core/heavy');
  assert.match(found[0]?.message ?? '', /bytes; expected at most 1048576/);
});

test('secrets in any file of a Skill', () => {
  putSkill('skills/core/leaky', 'leaky');
  put('skills/core/leaky/scripts/run.sh', 'export KEY=' + 'AKIA' + 'ABCDEFGHIJKLMNOP\n');
  putSkill('skills/core/clean', 'clean');
  const found = checkLibrary(root).filter((v) => v.rule === 'no-secrets');
  assert.equal(found.length, 1);
  assert.equal(found[0]?.path, 'skills/core/leaky/scripts/run.sh');
  assert.ok(!found[0]?.message.includes('AKIAABCDEF'));
});

test('secrets are found in a folder that is not a valid Skill', () => {
  put('skills/core/broken/SKILL.md', 'no front matter here\n');
  put('skills/core/broken/notes.txt', 'token ' + 'ghp_' + 'a'.repeat(36) + '\n');
  const found = checkLibrary(root).filter((v) => v.rule === 'no-secrets');
  assert.deepEqual(found.map((v) => v.path), ['skills/core/broken/notes.txt']);
});

test('CODEOWNERS covers every Area', () => {
  putSkill('skills/domain/web/a', 'a');
  putSkill('skills/domain/data/b', 'b');
  put('.github/CODEOWNERS', '# owners\n/skills/domain/web/ @web\n');
  const found = checkLibrary(root).filter((v) => v.rule === 'codeowners');
  assert.deepEqual(found.map((v) => v.path), ['skills/domain/data']);
  assert.match(found[0]?.message ?? '', /Area "data".*\/skills\/domain\/data\//);
});

test('CODEOWNERS accepts broader entries and flags a missing file', () => {
  putSkill('skills/domain/web/a', 'a');
  assert.deepEqual(rulesFound(), ['codeowners', 'skill-owner']);
  for (const entry of ['/skills/domain/ @x', '/skills/ @x', '* @x', 'skills/domain/web/ @x']) {
    put('.github/CODEOWNERS', `${entry}\n/skills/domain/web/a/ @x\n`);
    assert.deepEqual(rulesFound(), [], entry);
  }
});

test('every Skill needs its own Owner line', () => {
  putSkill('skills/always-on/a', 'a');
  putSkill('skills/core/b', 'b');
  putSkill('skills/domain/web/c', 'c');
  put('.github/CODEOWNERS', '/skills/ @x\n/skills/domain/web/ @x\n');
  const found = checkLibrary(root).filter((v) => v.rule === 'skill-owner');
  assert.deepEqual(found.map((v) => v.path), ['skills/always-on/a', 'skills/core/b', 'skills/domain/web/c']);
  assert.equal(found[1]?.message, 'Skill "b" has no Owner; expected a line `/skills/core/b/ @handle` in .github/CODEOWNERS');
});

test('an Owner line is accepted with or without slashes, and needs a handle', () => {
  putSkill('skills/core/b', 'b');
  put('.github/CODEOWNERS', '/skills/core/b/\n');
  assert.deepEqual(rulesFound(), ['skill-owner']);
  for (const pattern of ['/skills/core/b/', 'skills/core/b', '/skills/core/b']) {
    put('.github/CODEOWNERS', `${pattern} @ana\n`);
    assert.deepEqual(rulesFound(), [], pattern);
  }
});

test('a Skill with a broken SKILL.md still needs an Owner', () => {
  put('skills/core/broken/SKILL.md', 'no front matter\n');
  put('.github/CODEOWNERS', '/skills/core/ @x\n');
  const rules = checkLibrary(root).filter((v) => v.rule === 'skill-owner').map((v) => v.path);
  assert.deepEqual(rules, ['skills/core/broken']);
});

test('reports every violation, not only the first', () => {
  putSkill('skills/core/Bad_Name', 'Bad_Name', 'x'.repeat(2000));
  put('skills/core/no-md/readme.txt', 'x');
  put('.github/CODEOWNERS', '/skills/core/Bad_Name/ @x\n/skills/core/no-md/ @x\n');
  assert.deepEqual(rulesFound(), ['description-length', 'name-format', 'skill-md-required']);
});

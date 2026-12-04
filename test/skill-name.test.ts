import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { installSkill } from '../src/install/skill-installer.ts';
import { installableSkills, isValidSkillName } from '../src/library/skill-name.ts';
import { FakeAgentTarget, catalogSkillFixture } from './fakes/fake-agent-target.ts';

test('a Name is valid only as lower-case words joined by hyphens', () => {
  assert.equal(isValidSkillName('open-pull-request'), true);
  for (const name of ['../../escape', 'a/b', 'a\\b', '..', '', 'Upper', 'a--b', 'a b']) {
    assert.equal(isValidSkillName(name), false, name);
  }
});

test('a path-shaped Name is rejected', () => {
  const skill = catalogSkillFixture({ name: '../../escape', relativePath: 'skills/core/escape' });
  const { installable, rejected } = installableSkills([skill]);
  assert.deepEqual(installable, []);
  assert.match(rejected[0]?.reason ?? '', /must match/);
});

test('a Name that differs from its folder is rejected', () => {
  const skill = catalogSkillFixture({ name: 'other-name', relativePath: 'skills/core/differs' });
  assert.match(installableSkills([skill]).rejected[0]?.reason ?? '', /must equal its folder name "differs"/);
});

test('a Name used by two Skills rejects both', () => {
  const core = catalogSkillFixture({ name: 'twin', tier: 'core', relativePath: 'skills/core/twin' });
  const always = catalogSkillFixture({ name: 'twin', tier: 'always-on', relativePath: 'skills/always-on/twin' });
  const { installable, rejected } = installableSkills([core, always]);
  assert.deepEqual(installable, []);
  assert.equal(rejected.length, 2);
});

test('a well-formed Skill is installable', () => {
  const skill = catalogSkillFixture({ name: 'good-one', relativePath: 'skills/core/good-one' });
  assert.deepEqual(installableSkills([skill]).installable, [skill]);
});

// Regression: a Library with `name: ../../escape` once wrote two folders above the skills directory.
test('installSkill refuses a path-shaped Name and writes nothing', () => {
  const root = mkdtempSync(join(tmpdir(), 'shelf-'));
  try {
    const source = join(root, 'library', 'escape');
    mkdirSync(source, { recursive: true });
    writeFileSync(join(source, 'SKILL.md'), 'body');
    const target = new FakeAgentTarget('codex', join(root, 'home'));
    const skill = catalogSkillFixture({ name: '../../escape', absolutePath: source });
    assert.throws(
      () => installSkill({ skill, target, scope: 'user', projectRoot: root, library: 'x', commit: 'c', now: () => new Date(0) }),
      /Refusing to install skill "\.\.\/\.\.\/escape"/,
    );
    assert.equal(existsSync(join(root, 'home', 'escape')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

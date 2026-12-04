import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { folderRevision } from '../src/install/folder-revision.ts';
import { backupInstalledSkill, installSkill, removeInstalledSkill } from '../src/install/skill-installer.ts';
import type { InstallRequest } from '../src/install/skill-installer.ts';
import { FakeAgentTarget, catalogSkillFixture } from './fakes/fake-agent-target.ts';

let root = '';
let source = '';
let target: FakeAgentTarget;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shelf-'));
  source = join(root, 'library', 'tdd');
  mkdirSync(join(source, 'refs'), { recursive: true });
  writeFileSync(join(source, 'SKILL.md'), 'body');
  writeFileSync(join(source, 'refs', 'a.md'), 'ref');
  target = new FakeAgentTarget('claude-code', join(root, 'home'));
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

function request(overrides: Partial<InstallRequest> = {}): InstallRequest {
  const skill = catalogSkillFixture({ absolutePath: source, revision: folderRevision(source) });
  return { skill, target, scope: 'user', projectRoot: root, library: 'lib-url', commit: 'c1', now: () => new Date('2026-02-03T04:05:06.000Z'), ...overrides };
}

function destination(): string {
  return join(target.skillsDirectory('user', root), 'tdd');
}

test('installSkill copies the folder with the same folderRevision as its source', () => {
  installSkill(request());
  assert.equal(folderRevision(destination()), folderRevision(source));
});

test('installSkill returns the Installation record', () => {
  const installation = installSkill(request());
  assert.equal(installation.installedAt, '2026-02-03T04:05:06.000Z');
  assert.equal(installation.revision, folderRevision(source));
  assert.deepEqual([installation.name, installation.tool, installation.library, installation.commit], ['tdd', 'claude-code', 'lib-url', 'c1']);
});

test('installSkill replaces an existing folder and leaves no staging folder', () => {
  installSkill(request());
  writeFileSync(join(destination(), 'stale.md'), 'old');
  installSkill(request());
  assert.equal(existsSync(join(destination(), 'stale.md')), false);
  assert.equal(readFileSync(join(destination(), 'SKILL.md'), 'utf8'), 'body');
  assert.equal(existsSync(`${destination()}.shelf-tmp-${process.pid}`), false);
});

test('a failed copy keeps the existing Installation', () => {
  installSkill(request());
  const missing = catalogSkillFixture({ absolutePath: join(root, 'does-not-exist') });
  assert.throws(() => installSkill(request({ skill: missing })));
  assert.equal(readFileSync(join(destination(), 'SKILL.md'), 'utf8'), 'body');
});

test('removeInstalledSkill deletes only that folder', () => {
  installSkill(request());
  const sibling = join(target.skillsDirectory('user', root), 'keep');
  mkdirSync(sibling);
  removeInstalledSkill(target, 'user', root, 'tdd');
  assert.equal(existsSync(destination()), false);
  assert.equal(existsSync(sibling), true);
});

test('removeInstalledSkill refuses names that could leave the skills directory', () => {
  for (const name of ['..', '../x', 'a/b', 'a\\b', '']) {
    assert.throws(() => removeInstalledSkill(target, 'user', root, name), (error: Error) => error.message.includes(`"${name}"`));
  }
});

test('backupInstalledSkill moves the folder to <root>/<name>-<UTC timestamp> and returns that path', () => {
  const installed = join(root, 'home', 'skills', 'tdd');
  mkdirSync(join(installed, 'refs'), { recursive: true });
  writeFileSync(join(installed, 'SKILL.md'), 'my edit');
  const kept = backupInstalledSkill(installed, join(root, 'backup'), () => new Date('2026-02-03T04:05:06.789Z'));
  assert.equal(kept, join(root, 'backup', 'tdd-20260203T040506Z'));
  assert.equal(readFileSync(join(kept, 'SKILL.md'), 'utf8'), 'my edit');
  assert.equal(existsSync(installed), false);
});

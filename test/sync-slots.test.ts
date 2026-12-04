import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { buildSyncSlots } from '../src/install/sync-slots.ts';
import { folderRevision } from '../src/install/folder-revision.ts';
import { FakeAgentTarget, catalogSkillFixture, installationFixture } from './fakes/fake-agent-target.ts';

let root = '';
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'shelf-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

const emptyLock = { version: 1 as const, installations: [] };

test('Always-on and other Skills the lockfile does not track get no slot', () => {
  const catalog = [catalogSkillFixture({ name: 'a', tier: 'always-on' }), catalogSkillFixture({ name: 'b' })];
  const targets = [new FakeAgentTarget('claude-code', root), new FakeAgentTarget('codex', root)];
  assert.deepEqual(buildSyncSlots({ catalog, lock: emptyLock, targets, scope: 'user', projectRoot: root, revokedNames: [] }), []);
});

test('a lockfile entry whose name is revoked gets a revoked slot; the others do not', () => {
  const lock = { version: 1 as const, installations: [installationFixture({ name: 'a' }), installationFixture({ name: 'b' })] };
  const targets = [new FakeAgentTarget('claude-code', root)];
  const slots = buildSyncSlots({ catalog: [], lock, targets, scope: 'user', projectRoot: root, revokedNames: ['b'] });
  assert.deepEqual(slots.map((slot) => `${slot.name}:${slot.revoked}`), ['a:false', 'b:true']);
});

test('lockfile entries of the targets join the slots, without duplicates, and retired ones have no catalog', () => {
  const catalog = [catalogSkillFixture({ name: 'a', tier: 'always-on' })];
  const lock = { version: 1 as const, installations: [
    installationFixture({ name: 'a' }),
    installationFixture({ name: 'gone' }),
    installationFixture({ name: 'other', tool: 'codex' }),
  ] };
  const targets = [new FakeAgentTarget('claude-code', root)];
  const slots = buildSyncSlots({ catalog, lock, targets, scope: 'user', projectRoot: root, revokedNames: [] });
  assert.deepEqual(slots.map((s) => s.name), ['a', 'gone']);
  assert.equal(slots[1]?.catalog, null);
  assert.equal(slots[0]?.installation?.name, 'a');
});

test('folder state is read from the target skills directory for the scope', () => {
  const target = new FakeAgentTarget('claude-code', root);
  const folder = join(target.skillsDirectory('project', root), 'a');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'SKILL.md'), 'x');
  const catalog = [catalogSkillFixture({ name: 'a', tier: 'always-on' })];
  const lock = { version: 1 as const, installations: [installationFixture({ name: 'a', revision: folderRevision(folder) })] };
  const tracked = buildSyncSlots({ catalog, lock, targets: [target], scope: 'project', projectRoot: root, revokedNames: [] });
  assert.equal(tracked[0]?.folder, 'unchanged');
  writeFileSync(join(folder, 'SKILL.md'), 'edited');
  const edited = buildSyncSlots({ catalog, lock, targets: [target], scope: 'project', projectRoot: root, revokedNames: [] });
  assert.equal(edited[0]?.folder, 'edited');
});

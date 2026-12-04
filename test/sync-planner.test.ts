import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FolderState, SyncAction, SyncSlot } from '../src/contracts.ts';
import { planSync } from '../src/install/sync-planner.ts';
import { catalogSkillFixture, installationFixture } from './fakes/fake-agent-target.ts';

function slot(overrides: Partial<SyncSlot>): SyncSlot {
  return { name: 'tdd', tool: 'claude-code', catalog: catalogSkillFixture(), installation: installationFixture(), folder: 'unchanged', ...overrides };
}

function kinds(slots: SyncSlot[]): SyncAction['kind'][] {
  return planSync(slots).map((action) => action.kind);
}

test('gone from the Library with an Installation is reported as retired', () => {
  assert.deepEqual(kinds([slot({ catalog: null })]), ['report-retired']);
});

test('gone from the Library with no Installation does nothing', () => {
  assert.deepEqual(kinds([slot({ catalog: null, installation: null, folder: 'foreign' })]), []);
});

test('new Revision over a Local Edit is skipped', () => {
  assert.deepEqual(kinds([slot({ catalog: catalogSkillFixture({ revision: 'rev-2' }), folder: 'edited' })]), ['skip-local-edit']);
});

test('a deleted folder of an installed Skill is restored', () => {
  assert.deepEqual(kinds([slot({ folder: 'missing' })]), ['install']);
});

test('new Revision over an unchanged folder updates', () => {
  assert.deepEqual(kinds([slot({ catalog: catalogSkillFixture({ revision: 'rev-2' }) })]), ['update']);
});

test('same Revision, moved Tier retiers', () => {
  assert.deepEqual(kinds([slot({ catalog: catalogSkillFixture({ tier: 'domain', area: 'web' }) })]), ['retier']);
});

test('same Revision, moved Area retiers even over a Local Edit', () => {
  const moved = catalogSkillFixture({ area: 'data' });
  const installation = installationFixture({ area: 'web' });
  assert.deepEqual(kinds([slot({ catalog: moved, installation, folder: 'edited' })]), ['retier']);
});

test('same Revision, same placement, unchanged does nothing', () => {
  assert.deepEqual(kinds([slot({})]), []);
});

test('Always-on Skill not installed is left to the Mandatory Set, whatever the folder holds', () => {
  const catalog = catalogSkillFixture({ tier: 'always-on' });
  const states: FolderState[] = ['missing', 'foreign'];
  for (const folder of states) {
    assert.deepEqual(kinds([slot({ catalog, installation: null, folder })]), []);
  }
});

// The copy and the plugin may coexist until the person removes the copy; Sync never deletes it.
test('a copy whose Skill moved into Always-on is only retiered', () => {
  const catalog = catalogSkillFixture({ tier: 'always-on' });
  assert.deepEqual(kinds([slot({ catalog })]), ['retier']);
});

test('revoked with an unchanged copy removes it without a backup', () => {
  assert.deepEqual(planSync([slot({ revoked: true })]), [{ kind: 'remove-revoked', name: 'tdd', tool: 'claude-code', backup: false }]);
});

test('revoked over a Local Edit removes it and asks for a backup', () => {
  assert.deepEqual(planSync([slot({ revoked: true, folder: 'edited' })]), [{ kind: 'remove-revoked', name: 'tdd', tool: 'claude-code', backup: true }]);
});

test('revoked with a missing folder still removes the lockfile entry, no backup', () => {
  assert.deepEqual(planSync([slot({ revoked: true, folder: 'missing' })]), [{ kind: 'remove-revoked', name: 'tdd', tool: 'claude-code', backup: false }]);
});

test('revoked and gone from the Library is removed, not reported as retired', () => {
  assert.deepEqual(kinds([slot({ revoked: true, catalog: null })]), ['remove-revoked']);
});

test('revoked and never installed does nothing; a Foreign Skill of that name is never touched', () => {
  assert.deepEqual(kinds([slot({ revoked: true, installation: null, folder: 'missing' })]), []);
  assert.deepEqual(kinds([slot({ revoked: true, installation: null, folder: 'foreign' })]), []);
});

test('other Tiers not installed do nothing, whatever the folder holds', () => {
  const states: FolderState[] = ['missing', 'foreign'];
  for (const folder of states) {
    assert.deepEqual(kinds([slot({ installation: null, folder })]), []);
  }
});

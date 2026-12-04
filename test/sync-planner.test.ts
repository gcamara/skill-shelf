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

test('Always-on Skill not installed and no folder installs', () => {
  const catalog = catalogSkillFixture({ tier: 'always-on' });
  assert.deepEqual(kinds([slot({ catalog, installation: null, folder: 'missing' })]), ['install']);
});

test('Always-on Skill not installed with a Foreign folder is skipped', () => {
  const catalog = catalogSkillFixture({ tier: 'always-on' });
  assert.deepEqual(kinds([slot({ catalog, installation: null, folder: 'foreign' })]), ['skip-foreign']);
});

test('other Tiers not installed do nothing, whatever the folder holds', () => {
  const states: FolderState[] = ['missing', 'foreign'];
  for (const folder of states) {
    assert.deepEqual(kinds([slot({ installation: null, folder })]), []);
  }
});

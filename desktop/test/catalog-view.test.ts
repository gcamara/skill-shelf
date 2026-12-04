import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCatalog } from '../main/catalog/catalog-view.ts';
import { buildOverview } from '../main/controller/overview-builder.ts';
import { FakeMachineState, installationFixture, settingsFixture, snapshotFixture } from './fakes/fake-library.ts';

const person = { handle: '@Ana', avatarUrl: '', isMaintainer: false };

test('one row per Skill with owners, tier and ownership by case-insensitive handle', () => {
  const rows = buildCatalog({ snapshot: snapshotFixture(), lock: { version: 1, installations: [] }, person, machine: new FakeMachineState() });
  const tdd = rows.find((row) => row.name === 'tdd');
  assert.deepEqual([tdd?.tier, tdd?.owners, tdd?.ownedByMe], ['core', ['@ana'], true]);
  assert.equal(rows.find((row) => row.name === 'safe-shell')?.ownedByMe, false);
});

test('signed out means ownedByMe is false everywhere', () => {
  const rows = buildCatalog({ snapshot: snapshotFixture(), lock: { version: 1, installations: [] }, person: null, machine: new FakeMachineState() });
  assert.equal(rows.every((row) => !row.ownedByMe), true);
});

test('installedIn lists lockfile Tools, and Always-on reaches every detected Tool', () => {
  const machine = new FakeMachineState();
  const lock = { version: 1 as const, installations: [installationFixture({ name: 'tdd', tool: 'codex' })] };
  const rows = buildCatalog({ snapshot: snapshotFixture(), lock, person: null, machine });
  assert.deepEqual(rows.find((row) => row.name === 'tdd')?.installedIn, ['codex']);
  const mandatory = rows.find((row) => row.name === 'safe-shell');
  assert.deepEqual([mandatory?.mandatory, mandatory?.installedIn], [true, ['claude-code']]);
});

test('localEdit is true when any copy was changed by hand', () => {
  const machine = new FakeMachineState();
  machine.edited.add('tdd');
  const lock = { version: 1 as const, installations: [installationFixture()] };
  const rows = buildCatalog({ snapshot: snapshotFixture(), lock, person: null, machine });
  assert.equal(rows.find((row) => row.name === 'tdd')?.localEdit, true);
});

test('a revoked Skill is left out of the catalogue', () => {
  const snapshot = snapshotFixture({ settings: settingsFixture({ revoked: [{ name: 'tdd', reason: 'leaks' }] }) });
  const rows = buildCatalog({ snapshot, lock: { version: 1, installations: [] }, person: null, machine: new FakeMachineState() });
  assert.equal(rows.some((row) => row.name === 'tdd'), false);
});

test('the overview lists the Mandatory Set per detected Tool and flags missing sign-in', () => {
  const machine = new FakeMachineState();
  const snapshot = snapshotFixture({ settings: settingsFixture({ githubClientId: null }) });
  const overview = buildOverview({ libraryUrl: 'u', snapshot, tools: machine.tools(), relay: 'none', lastSyncAt: null, person: null });
  assert.deepEqual(overview.tools.map((tool) => tool.mandatory), [['safe-shell'], []]);
  assert.equal(overview.signInAvailable, false);
  assert.equal(buildOverview({ libraryUrl: 'u', snapshot: null, tools: [], relay: 'none', lastSyncAt: null, person: null }).commit, '');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogEntry, ToolStatus } from '../shared/desktop-bridge.ts';
import { dotClassOf, libraryPathOf, machineStateOf, mayManageSkill, ownersLineOf, toolStateOf } from '../ui/src/app/workbench/skill-facts.ts';

const entry = (overrides: Partial<CatalogEntry> = {}): CatalogEntry => ({ name: 'tdd', tier: 'core', area: null, description: '', owners: ['@ana'], installedIn: [], mandatory: false, localEdit: false, ownedByMe: false, ...overrides });
const codex: ToolStatus = { tool: 'codex', label: 'Codex', detected: true, mandatory: ['safe-shell'] };

test('libraryPathOf puts a Domain Skill under its Area', () => {
  assert.equal(libraryPathOf(entry()), 'skills/core/tdd');
  assert.equal(libraryPathOf(entry({ tier: 'domain', area: 'web' })), 'skills/domain/web/tdd');
});

test('machineStateOf and dotClassOf: mandatory, edited, installed, absent', () => {
  const states = [entry({ mandatory: true }), entry({ installedIn: ['codex'], localEdit: true }), entry({ installedIn: ['codex'] }), entry()];
  assert.deepEqual(states.map(machineStateOf), ['Mandatory', 'Installed, edited', 'Installed', 'Not installed']);
  assert.deepEqual(states.map(dotClassOf), ['dot here', 'dot edited', 'dot here', 'dot']);
});

test('toolStateOf tells a missing Tool, a delivered mandatory Skill and a pending one apart', () => {
  assert.equal(toolStateOf(entry(), { ...codex, detected: false }), 'Tool not found on this machine');
  assert.equal(toolStateOf(entry({ name: 'safe-shell', mandatory: true }), codex), 'In the Mandatory Set');
  assert.equal(toolStateOf(entry({ mandatory: true }), codex), 'Mandatory, arrives on the next Sync');
  assert.equal(toolStateOf(entry({ installedIn: ['codex'] }), codex), 'Installed');
});

test('ownersLineOf marks the signed-in Owner and names a missing one', () => {
  assert.equal(ownersLineOf(entry({ ownedByMe: true })), '@ana (you)');
  assert.equal(ownersLineOf(entry({ owners: [] })), 'No Owner set');
});

test('mayManageSkill lets the Owner and a Maintainer in, and nobody who is signed out', () => {
  const reader = { handle: '@bo', avatarUrl: '', isMaintainer: false };
  assert.equal(mayManageSkill(entry({ ownedByMe: true }), reader), true);
  assert.equal(mayManageSkill(entry({ ownedByMe: false }), { ...reader, isMaintainer: true }), true);
  assert.equal(mayManageSkill(entry({ ownedByMe: false }), reader), false);
  assert.equal(mayManageSkill(entry({ ownedByMe: true }), null), false);
});

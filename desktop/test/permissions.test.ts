import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertChangeFitsTier, assertMayInstall, assertMayPropose, assertMayRemove } from '../main/permissions/permissions.ts';
import { skillFixture } from './fakes/fake-library.ts';

const owner = { handle: '@ana', avatarUrl: '', isMaintainer: false };
const maintainer = { handle: '@mo', avatarUrl: '', isMaintainer: true };
const stranger = { handle: '@zed', avatarUrl: '', isMaintainer: false };
const skill = skillFixture();

test('an Owner or a Maintainer may propose; a stranger and a signed-out person may not', () => {
  const change = { kind: 'retire', name: 'tdd' } as const;
  assertMayPropose(change, owner, skill, ['@ana']);
  assertMayPropose(change, maintainer, skill, ['@ana']);
  assert.throws(() => assertMayPropose(change, stranger, skill, ['@ana']), /@zed may not retire "tdd".*@ana/);
  assert.throws(() => assertMayPropose(change, null, skill, ['@ana']), /not signed in/);
});

test('revoke follows the same rule', () => {
  assert.throws(() => assertMayPropose({ kind: 'revoke', name: 'tdd', reason: 'x' }, stranger, skill, []), /nobody listed in CODEOWNERS/);
});

test('promote refuses an Always-on Skill, demote refuses Domain and Core without an Area', () => {
  assert.throws(() => assertChangeFitsTier({ kind: 'promote', name: 'x' }, skillFixture({ name: 'x', tier: 'always-on' })), /already Always-on/);
  assert.throws(() => assertChangeFitsTier({ kind: 'demote', name: 'x', area: null }, skillFixture({ name: 'x', tier: 'domain' })), /already in Domain/);
  assert.throws(() => assertChangeFitsTier({ kind: 'demote', name: 'tdd', area: null }, skill), /without an Area/);
  assert.throws(() => assertChangeFitsTier({ kind: 'demote', name: 'tdd', area: '../x' }, skill), /without an Area/);
  assertChangeFitsTier({ kind: 'demote', name: 'tdd', area: 'web' }, skill);
  assertChangeFitsTier({ kind: 'promote', name: 'tdd' }, skill);
});

test('install refuses mandatory and revoked Skills, removal refuses mandatory ones', () => {
  const always = skillFixture({ name: 'safe-shell', tier: 'always-on' });
  assert.throws(() => assertMayInstall(always, new Map()), /part of the Mandatory Set/);
  assert.throws(() => assertMayInstall(skill, new Map([['tdd', 'leaks']])), /revoked.*leaks/);
  assertMayInstall(skill, new Map());
  assert.throws(() => assertMayRemove(always), /part of the Mandatory Set/);
  assertMayRemove(skill);
});

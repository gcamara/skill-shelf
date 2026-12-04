import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNotifiable, reviewNotification, syncNotification } from '../main/activity/notification-policy.ts';
import { changeFixture } from './fakes/fake-ports.ts';
import { pullRequestFixture } from './fakes/fake-github.ts';

test('mandatory installs, updates and removals are notifiable', () => {
  for (const kind of ['installed', 'updated', 'removed'] as const) assert.equal(isNotifiable(changeFixture({ kind })), true);
});

test('a Revocation is notifiable even when it did not come through the Mandatory Set', () => {
  assert.equal(isNotifiable(changeFixture({ kind: 'revoked', mandatory: false })), true);
});

test('copies, skips and retirements stay in the history', () => {
  assert.equal(isNotifiable(changeFixture({ kind: 'installed', mandatory: false })), false);
  assert.equal(isNotifiable(changeFixture({ kind: 'skipped' })), false);
  assert.equal(isNotifiable(changeFixture({ kind: 'retired' })), false);
});

test('nothing notifiable gives no notification', () => {
  assert.equal(syncNotification([changeFixture({ kind: 'skipped' })]), null);
  assert.equal(syncNotification([]), null);
});

test('one change names itself', () => {
  assert.equal(syncNotification([changeFixture({ name: 'safe-shell' })])?.title, 'Mandatory Skill installed: safe-shell');
});

test('three mandatory changes collapse into one line', () => {
  const changes = ['a', 'b', 'c'].map((name) => changeFixture({ name }));
  const message = syncNotification(changes);
  assert.equal(message?.title, '3 mandatory Skills changed');
  assert.equal(message?.body, 'a, b, c');
});

test('the same Skill in two Tools counts once', () => {
  const changes = [changeFixture({ tool: 'claude-code' }), changeFixture({ tool: 'codex' })];
  assert.equal(syncNotification(changes)?.title, 'Mandatory Skill installed: safe-shell');
});

test('a mix that includes a Revocation says Skills changed on this machine', () => {
  const changes = [changeFixture({ name: 'a' }), changeFixture({ name: 'b', kind: 'revoked' })];
  assert.equal(syncNotification(changes)?.title, '2 Skills changed on this machine');
});

test('review notifications name one pull request or count several', () => {
  assert.equal(reviewNotification([]), null);
  assert.equal(reviewNotification([pullRequestFixture()])?.title, 'Review wanted: Promote tdd');
  assert.equal(reviewNotification([pullRequestFixture({ number: 1 }), pullRequestFixture({ number: 2 })])?.title, '2 pull requests wait on your review');
});

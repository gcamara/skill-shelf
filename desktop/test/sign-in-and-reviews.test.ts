import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ActivityLog } from '../main/activity/activity-log.ts';
import { ActivityRecorder } from '../main/activity/activity-recorder.ts';
import { PushHub } from '../main/controller/push-hub.ts';
import { ReviewWatcher } from '../main/controller/review-watcher.ts';
import { SignInService } from '../main/controller/sign-in-service.ts';
import { DesktopSettingsStore } from '../main/settings/desktop-settings.ts';
import type { SignedInPerson } from '../shared/desktop-bridge.ts';
import { FakeDeviceFlow, FakeGitHubGateway, pullRequestFixture } from './fakes/fake-github.ts';
import { FakeNotifier, MemoryTokenVault, RecordingLogger } from './fakes/fake-ports.ts';
import { settle } from './fakes/desk-fixture.ts';

function buildSignIn(token: string | null = null) {
  const changes: (SignedInPerson | null)[] = [];
  const parts = { flow: new FakeDeviceFlow(), vault: new MemoryTokenVault(token), github: new FakeGitHubGateway(), logger: new RecordingLogger() };
  const service = new SignInService({ ...parts, onChange: (person) => changes.push(person) });
  return { service, changes, ...parts };
}

test('begin returns the code at once and the person arrives when the flow finishes', async () => {
  const { service, changes, vault, github } = buildSignIn();
  github.maintainer = true;
  const shown = await service.begin('Iv1.abc');
  assert.equal(shown.userCode, 'ABCD-1234');
  assert.equal(shown.expiresAt, '2026-01-01T00:15:00.000Z');
  await settle();
  assert.equal(vault.token, 'gho_faketoken');
  assert.deepEqual(changes, [{ handle: '@ana', avatarUrl: 'https://avatars.test/ana', isMaintainer: true }]);
  assert.equal(service.current()?.handle, '@ana');
});

test('a failed flow clears the vault, stays signed out and logs the reason without the token', async () => {
  const { service, changes, flow, logger, vault } = buildSignIn();
  flow.token = new Error('expired');
  await service.begin('Iv1.abc');
  await settle();
  assert.equal(service.current(), null);
  assert.equal(changes.length, 0);
  assert.equal(vault.token, null);
  assert.deepEqual(logger.events, [{ event: 'sign-in-failed', fields: { reason: 'expired' } }]);
});

test('restore picks up a stored token; signOut clears it and reports signed out', async () => {
  const { service, changes, vault } = buildSignIn('gho_old');
  await service.restore();
  assert.equal(service.current()?.handle, '@ana');
  service.signOut();
  assert.equal(vault.token, null);
  assert.deepEqual(changes, [null]);
});

test('restore with a token GitHub rejects logs and stays signed out', async () => {
  const { service, github, logger } = buildSignIn('gho_revoked');
  github.currentUser = async () => { throw new Error('401'); };
  await service.restore();
  assert.equal(service.current(), null);
  assert.equal(logger.events[0]?.event, 'sign-in-restore-failed');
});

function buildWatcher() {
  const dir = mkdtempSync(join(tmpdir(), 'reviews-'));
  const github = new FakeGitHubGateway();
  const notifier = new FakeNotifier();
  const settings = new DesktopSettingsStore(join(dir, 'desktop.json'));
  const log = new ActivityLog(join(dir, 'activity.jsonl'));
  let id = 0;
  const watcher = new ReviewWatcher({ github, settings, recorder: new ActivityRecorder(log, new PushHub()), notifier, logger: new RecordingLogger(), now: () => new Date('2026-03-01T10:00:00.000Z'), nextId: () => `r${(id += 1)}` });
  return { watcher, github, notifier, log, settings };
}

test('a pull request that newly waits on me is recorded and notified once', async () => {
  const { watcher, github, notifier, log } = buildWatcher();
  github.pulls = [pullRequestFixture({ number: 7, waitsOnMe: true }), pullRequestFixture({ number: 8, waitsOnMe: false })];
  await watcher.check('@ana');
  await watcher.check('@ana');
  assert.equal(notifier.shown.length, 1);
  const entries = log.readNewestFirst();
  assert.deepEqual(entries.map((entry) => [entry.kind, entry.name, entry.notified]), [['review-waiting', '#7', true]]);
});

test('a number that stopped waiting is forgotten, so a new request raises it again', async () => {
  const { watcher, github, notifier, settings } = buildWatcher();
  github.pulls = [pullRequestFixture({ number: 7, waitsOnMe: true })];
  await watcher.check('@ana');
  github.pulls = [];
  await watcher.check('@ana');
  assert.deepEqual(settings.read().seenReviewRequests, []);
  github.pulls = [pullRequestFixture({ number: 7, waitsOnMe: true })];
  await watcher.check('@ana');
  assert.equal(notifier.shown.length, 2);
});

test('a failing GitHub call is logged, never thrown', async () => {
  const { watcher, github, notifier } = buildWatcher();
  github.listFailure = new Error('rate limited');
  await watcher.check('@ana');
  assert.equal(notifier.shown.length, 0);
});

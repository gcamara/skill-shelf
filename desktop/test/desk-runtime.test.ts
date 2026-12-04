import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FALLBACK_INTERVAL_MS } from '../main/sync/sync-coordinator.ts';
import { REVIEW_POLL_MS } from '../main/controller/desk-runtime.ts';
import { makeDesk, settle } from './fakes/desk-fixture.ts';
import { pullRequestFixture } from './fakes/fake-github.ts';
import { settingsFixture, snapshotFixture } from './fakes/fake-library.ts';

const WITH_RELAY = settingsFixture({ relayUrl: 'https://relay.test' });

test('start Syncs once and, with no Relay, turns on the 15 minute fallback timer', async () => {
  const desk = makeDesk();
  await desk.runtime.start();
  await settle();
  assert.equal(desk.sync.runs, 1);
  assert.deepEqual(desk.timers.liveIntervals().sort((a, b) => a - b), [REVIEW_POLL_MS, FALLBACK_INTERVAL_MS]);
  assert.equal((await desk.controller.overview()).relay, 'none');
});

test('with a Relay the app subscribes, drops the timer and Syncs on connect and on every event', async () => {
  const desk = makeDesk();
  desk.reader.snapshot = snapshotFixture({ settings: WITH_RELAY });
  await desk.runtime.start();
  await settle();
  const stream = desk.streams[0];
  assert.ok(stream?.listener);
  assert.deepEqual(desk.timers.liveIntervals(), [REVIEW_POLL_MS]);
  assert.equal((await desk.controller.overview()).relay, 'reconnecting');
  const before = desk.sync.runs;
  stream.listener.onConnected();
  await settle();
  assert.equal((await desk.controller.overview()).relay, 'connected');
  stream.listener.onEvent({ library: 'x', commit: 'c', publishedAt: '2026-03-01T10:00:00.000Z' });
  await settle();
  assert.ok(desk.sync.runs >= before + 2);
  stream.listener.onDisconnected();
  assert.equal((await desk.controller.overview()).relay, 'reconnecting');
});

test('a failed Sync does not stop the app; the next trigger Syncs again', async () => {
  const desk = makeDesk();
  desk.sync.script.push(new Error('git fetch failed'));
  await desk.runtime.start();
  await settle();
  assert.equal((await desk.controller.activity())[0]?.kind, 'sync-failed');
  await desk.controller.syncNow();
  assert.equal(desk.sync.runs, 2);
});

test('a Relay that appears in the Library after the first Sync is picked up', async () => {
  const desk = makeDesk();
  desk.reader.failure = new Error('offline');
  await desk.runtime.start();
  await settle();
  assert.equal(desk.streams.length, 0);
  desk.reader.failure = null;
  desk.reader.snapshot = snapshotFixture({ settings: WITH_RELAY });
  await desk.controller.syncNow();
  await settle();
  assert.equal(desk.streams.length, 1);
  assert.equal(desk.timers.liveIntervals().includes(FALLBACK_INTERVAL_MS), false);
});

test('stop closes the stream and cancels every timer', async () => {
  const desk = makeDesk();
  desk.reader.snapshot = snapshotFixture({ settings: WITH_RELAY });
  await desk.runtime.start();
  await settle();
  desk.runtime.stop();
  assert.equal(desk.streams[0]?.closed, true);
  assert.deepEqual(desk.timers.liveIntervals(), []);
});

test('after a Sync a signed-in person is told about pull requests waiting on them', async () => {
  const desk = makeDesk();
  await desk.controller.beginSignIn();
  await settle();
  desk.github.pulls = [pullRequestFixture({ waitsOnMe: true })];
  await desk.controller.syncNow();
  await settle();
  assert.equal(desk.notifier.shown.some((message) => message.title.startsWith('Review wanted')), true);
});

test('a stored token signs the person in at start', async () => {
  const desk = makeDesk();
  desk.vault.token = 'gho_old';
  await desk.runtime.start();
  await settle();
  assert.equal((await desk.controller.overview()).person?.handle, '@ana');
});

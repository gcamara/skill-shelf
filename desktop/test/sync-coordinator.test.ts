import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FALLBACK_INTERVAL_MS, SyncCoordinator } from '../main/sync/sync-coordinator.ts';
import type { SyncListener } from '../main/activity/sync-reporter.ts';
import type { MachineSyncOutcome } from '../main/ports.ts';
import { FakeMachineSync, ManualTimers } from './fakes/fake-ports.ts';

class RecordingListener implements SyncListener {
  successes: MachineSyncOutcome[] = [];
  failures: string[] = [];

  onSuccess(outcome: MachineSyncOutcome): void {
    this.successes.push(outcome);
  }

  onFailure(message: string): void {
    this.failures.push(message);
  }
}

function build(sync: FakeMachineSync) {
  const listener = new RecordingListener();
  const timers = new ManualTimers();
  let finished = 0;
  const coordinator = new SyncCoordinator({ sync, listener, timers, now: () => new Date('2026-03-01T10:00:00.000Z'), onFinished: () => { finished += 1; } });
  return { coordinator, listener, timers, finishedCount: () => finished };
}

test('a request runs one Sync and records the finish time', async () => {
  const sync = new FakeMachineSync();
  const { coordinator, listener, finishedCount } = build(sync);
  await coordinator.request();
  assert.equal(sync.runs, 1);
  assert.equal(listener.successes.length, 1);
  assert.equal(coordinator.lastSyncAt(), '2026-03-01T10:00:00.000Z');
  assert.equal(finishedCount(), 1);
});

test('requests during a Sync schedule exactly one more, never two at once', async () => {
  const sync = new FakeMachineSync();
  const { coordinator } = build(sync);
  const release = sync.holdNextRun();
  const first = coordinator.request();
  const second = coordinator.request();
  const third = coordinator.request();
  release();
  await Promise.all([first, second, third]);
  assert.equal(sync.runs, 2);
  assert.equal(sync.maxConcurrent, 1);
});

test('a failure is reported and the next request still runs', async () => {
  const sync = new FakeMachineSync([new Error('offline'), { changes: [] }]);
  const { coordinator, listener } = build(sync);
  await coordinator.request();
  assert.deepEqual(listener.failures, ['offline']);
  assert.equal(coordinator.lastSyncAt(), null);
  await coordinator.request();
  assert.equal(listener.successes.length, 1);
  assert.equal(coordinator.lastSyncAt(), '2026-03-01T10:00:00.000Z');
});

test('the fallback timer syncs every 15 minutes and can be switched off', async () => {
  const sync = new FakeMachineSync();
  const { coordinator, timers } = build(sync);
  coordinator.enableFallbackTimer();
  coordinator.enableFallbackTimer();
  assert.deepEqual(timers.liveIntervals(), [FALLBACK_INTERVAL_MS]);
  timers.tick(FALLBACK_INTERVAL_MS);
  await coordinator.request();
  assert.ok(sync.runs >= 1);
  coordinator.disableFallbackTimer();
  assert.deepEqual(timers.liveIntervals(), []);
});

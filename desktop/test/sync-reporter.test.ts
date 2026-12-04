import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ActivityLog } from '../main/activity/activity-log.ts';
import { ActivityRecorder } from '../main/activity/activity-recorder.ts';
import { SyncReporter } from '../main/activity/sync-reporter.ts';
import { PushHub } from '../main/controller/push-hub.ts';
import type { DeskPush } from '../shared/desktop-bridge.ts';
import { FakeNotifier, changeFixture } from './fakes/fake-ports.ts';

function build() {
  const log = new ActivityLog(join(mkdtempSync(join(tmpdir(), 'reporter-')), 'activity.jsonl'));
  const push = new PushHub();
  const pushes: DeskPush[] = [];
  push.subscribe((item) => pushes.push(item));
  const notifier = new FakeNotifier();
  let id = 0;
  const reporter = new SyncReporter({ recorder: new ActivityRecorder(log, push), notifier, now: () => new Date('2026-03-01T10:00:00.000Z'), nextId: () => `id-${(id += 1)}` });
  return { reporter, log, notifier, pushes };
}

test('each change becomes an entry and notified marks the ones that raised a notification', () => {
  const { reporter, log } = build();
  reporter.onSuccess({ changes: [changeFixture({ name: 'a' }), changeFixture({ name: 'b', mandatory: false }), changeFixture({ name: 'c', kind: 'skipped' })] });
  const entries = log.readNewestFirst().reverse();
  assert.deepEqual(entries.map((item) => [item.name, item.notified]), [['a', true], ['b', false], ['c', false]]);
});

test('several mandatory changes raise one notification and every entry is pushed', () => {
  const { reporter, notifier, pushes } = build();
  reporter.onSuccess({ changes: [changeFixture({ name: 'a' }), changeFixture({ name: 'b' }), changeFixture({ name: 'c' })] });
  assert.equal(notifier.shown.length, 1);
  assert.equal(notifier.shown[0]?.title, '3 mandatory Skills changed');
  assert.equal(pushes.filter((item) => item.kind === 'activity').length, 3);
});

test('a failure becomes a sync-failed entry carrying the message, with no notification', () => {
  const { reporter, log, notifier } = build();
  reporter.onFailure('git fetch failed: offline');
  const [first] = log.readNewestFirst();
  assert.equal(first?.kind, 'sync-failed');
  assert.equal(first?.detail, 'git fetch failed: offline');
  assert.equal(notifier.shown.length, 0);
});

test('an empty outcome writes nothing', () => {
  const { reporter, log, notifier } = build();
  reporter.onSuccess({ changes: [] });
  assert.deepEqual(log.readNewestFirst(), []);
  assert.equal(notifier.shown.length, 0);
});

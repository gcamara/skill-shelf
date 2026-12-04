import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ActivityLog } from '../main/activity/activity-log.ts';
import type { ActivityEntry } from '../shared/desktop-bridge.ts';

function entry(id: string): ActivityEntry {
  return { id, at: '2026-03-01T10:00:00.000Z', kind: 'installed', name: 'tdd', tool: null, detail: 'd', notified: false };
}

function freshFile(): string {
  return join(mkdtempSync(join(tmpdir(), 'activity-')), '.skill-shelf', 'activity.jsonl');
}

test('an empty history reads as an empty list', () => {
  assert.deepEqual(new ActivityLog(freshFile()).readNewestFirst(), []);
});

test('entries come back newest first', () => {
  const log = new ActivityLog(freshFile());
  log.append([entry('a'), entry('b')]);
  log.append([entry('c')]);
  assert.deepEqual(log.readNewestFirst().map((item) => item.id), ['c', 'b', 'a']);
});

test('the file keeps only the newest entries up to the cap', () => {
  const file = freshFile();
  const log = new ActivityLog(file, 3);
  log.append([entry('1'), entry('2'), entry('3'), entry('4'), entry('5')]);
  assert.deepEqual(log.readNewestFirst().map((item) => item.id), ['5', '4', '3']);
  assert.equal(readFileSync(file, 'utf8').trim().split('\n').length, 3);
});

test('the default cap is 500 entries', () => {
  const log = new ActivityLog(freshFile());
  log.append(Array.from({ length: 520 }, (_, index) => entry(String(index))));
  assert.equal(log.readNewestFirst().length, 500);
  assert.equal(log.readNewestFirst()[0]?.id, '519');
});

test('a damaged line is skipped, the rest is kept', () => {
  const file = freshFile();
  const log = new ActivityLog(file);
  log.append([entry('a')]);
  writeFileSync(file, `${readFileSync(file, 'utf8')}{not json\n`);
  assert.deepEqual(log.readNewestFirst().map((item) => item.id), ['a']);
});

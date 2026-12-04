import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { runSmoke } from '../main/smoke.ts';

test('the smoke run prints exactly one JSON line and works against fakes', async () => {
  const lines: string[] = [];
  await runSmoke({ SKILL_SHELF_HOME_DIR: mkdtempSync(join(tmpdir(), 'smoke-')) }, (line) => lines.push(line));
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0] ?? ''), { smoke: true, ok: true, commit: 'abc123', tools: 2, catalog: 3, history: 0, cipher: true });
});

test('the smoke run refuses to start without a temporary home', async () => {
  await assert.rejects(runSmoke({}, () => undefined), /needs SKILL_SHELF_HOME_DIR/);
});

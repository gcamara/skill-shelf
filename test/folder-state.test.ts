import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { folderStateOf } from '../src/install/folder-state.ts';
import { folderRevision } from '../src/install/folder-revision.ts';
import { installationFixture } from './fakes/fake-agent-target.ts';

let root = '';
let folder = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shelf-'));
  folder = join(root, 'tdd');
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

function writeSkill(): void {
  mkdirSync(folder);
  writeFileSync(join(folder, 'SKILL.md'), 'hello');
}

test('missing when the folder does not exist', () => {
  assert.equal(folderStateOf(folder, installationFixture()), 'missing');
  assert.equal(folderStateOf(folder, null), 'missing');
});

test('foreign when the folder exists and nothing is recorded', () => {
  writeSkill();
  assert.equal(folderStateOf(folder, null), 'foreign');
});

test('unchanged when the bytes match the recorded revision', () => {
  writeSkill();
  assert.equal(folderStateOf(folder, installationFixture({ revision: folderRevision(folder) })), 'unchanged');
});

test('edited when the bytes differ from the recorded revision', () => {
  writeSkill();
  const recorded = folderRevision(folder);
  writeFileSync(join(folder, 'SKILL.md'), 'changed');
  assert.equal(folderStateOf(folder, installationFixture({ revision: recorded })), 'edited');
});

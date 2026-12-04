import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import {
  findInstallation, lockFilePath, readInstallLock, withInstallation, withoutInstallation, writeInstallLock,
} from '../src/install/install-lock.ts';
import { installationFixture } from './fakes/fake-agent-target.ts';

let root = '';
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'shelf-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

test('lockFilePath puts the User Scope lock under the home directory', () => {
  assert.equal(lockFilePath('user', '/repo', '/home/ana'), join('/home/ana', '.skill-shelf', 'lock.json'));
});

test('lockFilePath puts the Project Scope lock at the project root', () => {
  assert.equal(lockFilePath('project', '/repo', '/home/ana'), join('/repo', '.skill-shelf.lock.json'));
});

test('readInstallLock returns an empty lock when the file is missing', () => {
  assert.deepEqual(readInstallLock(join(root, 'none.json')), { version: 1, installations: [] });
});

test('readInstallLock names the file and value when JSON is invalid', () => {
  const file = join(root, 'bad.json');
  writeFileSync(file, '{oops');
  assert.throws(() => readInstallLock(file), (error: Error) => error.message.includes(file) && error.message.includes('{oops'));
});

test('readInstallLock rejects a version other than 1', () => {
  const file = join(root, 'v2.json');
  writeFileSync(file, JSON.stringify({ version: 2, installations: [] }));
  assert.throws(() => readInstallLock(file), (error: Error) => error.message.includes(file) && error.message.includes('"version":2'));
});

test('writeInstallLock creates parents, sorts entries, ends with a newline and leaves no temp file', () => {
  const file = join(root, 'nested', 'lock.json');
  const lock = { version: 1 as const, installations: [
    installationFixture({ name: 'b' }),
    installationFixture({ name: 'a', tool: 'codex' }),
    installationFixture({ name: 'a', tool: 'claude-code' }),
  ] };
  writeInstallLock(file, lock);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.endsWith('}\n'));
  const names = readInstallLock(file).installations.map((entry) => `${entry.name}/${entry.tool}`);
  assert.deepEqual(names, ['a/claude-code', 'a/codex', 'b/claude-code']);
  assert.deepEqual(readdirSync(join(root, 'nested')), ['lock.json']);
});

test('findInstallation matches on name and tool', () => {
  const lock = { version: 1 as const, installations: [installationFixture({ tool: 'codex' })] };
  assert.equal(findInstallation(lock, 'tdd', 'claude-code'), null);
  assert.equal(findInstallation(lock, 'tdd', 'codex')?.name, 'tdd');
});

test('withInstallation replaces the same name and tool without mutating the input', () => {
  const lock = { version: 1 as const, installations: [installationFixture({ revision: 'old' })] };
  const next = withInstallation(lock, installationFixture({ revision: 'new' }));
  assert.equal(next.installations.length, 1);
  assert.equal(next.installations[0]?.revision, 'new');
  assert.equal(lock.installations[0]?.revision, 'old');
});

test('withoutInstallation removes only that name and tool', () => {
  const lock = { version: 1 as const, installations: [installationFixture(), installationFixture({ tool: 'codex' })] };
  const next = withoutInstallation(lock, 'tdd', 'codex');
  assert.deepEqual(next.installations.map((entry) => entry.tool), ['claude-code']);
  assert.equal(lock.installations.length, 2);
});

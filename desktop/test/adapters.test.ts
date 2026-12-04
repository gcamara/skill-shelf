import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { LibrarySource } from '../../src/contracts.ts';
import { CliLibraryReader } from '../main/adapters/cli-library-reader.ts';
import { changesFromReport } from '../main/cli-machine-sync.ts';
import { FetchHttpClient } from '../main/github/fetch-http-client.ts';
import { skillFixture } from './fakes/fake-library.ts';

function writeSkill(root: string, relative: string, name: string): void {
  mkdirSync(join(root, relative), { recursive: true });
  writeFileSync(join(root, relative, 'SKILL.md'), `---\nname: ${name}\ndescription: about ${name}\n---\nBody\n`);
}

class FakeLibrarySource implements LibrarySource {
  readonly path: string;

  constructor(path: string) {
    this.path = path;
  }

  async fetch(): Promise<{ path: string; commit: string }> {
    return { path: this.path, commit: 'deadbeef' };
  }
}

test('the library reader returns catalogue, commit, settings and owners, and reads SKILL.md', async () => {
  const root = mkdtempSync(join(tmpdir(), 'library-'));
  writeSkill(root, 'skills/core/tdd', 'tdd');
  writeSkill(root, 'skills/always-on/safe-shell', 'safe-shell');
  const settings = { relayUrl: null, githubClientId: 'Iv1.x', revoked: [] };
  const reader = new CliLibraryReader(new FakeLibrarySource(root), 'https://github.com/acme/shelf.git', 'main', { readSettings: () => settings, ownersOf: (_root, path) => [`@owner-of-${path.split('/').at(-1)}`] });
  const snapshot = await reader.read();
  assert.deepEqual(snapshot.skills.map((skill) => skill.name), ['safe-shell', 'tdd']);
  assert.equal(snapshot.commit, 'deadbeef');
  assert.deepEqual(snapshot.ownersByName['tdd'], ['@owner-of-tdd']);
  assert.match(await reader.skillMarkdown(snapshot.skills[1] ?? skillFixture()), /name: tdd/);
});

test('the CLI report maps to the app change list, flagging the Mandatory Set', () => {
  const skill = skillFixture();
  const changes = changesFromReport({
    actions: [
      { kind: 'install', name: 'tdd', tool: 'codex', skill },
      { kind: 'skip-local-edit', name: 'tdd', tool: 'claude-code' },
      { kind: 'report-retired', name: 'old', tool: 'codex' },
      { kind: 'remove-revoked', name: 'leaky', tool: 'codex', backup: true },
    ],
    mandatory: [{ tool: 'claude-code', current: ['a', 'b', 'c'], added: ['a'], removed: ['b'], updated: ['c'] }],
  });
  assert.deepEqual(changes.map((change) => [change.kind, change.name, change.mandatory]), [['installed', 'tdd', false], ['skipped', 'tdd', false], ['retired', 'old', false], ['revoked', 'leaky', false], ['installed', 'a', true], ['updated', 'c', true], ['removed', 'b', true]]);
  assert.match(changes[3]?.detail ?? '', /backed up/);
});

test('the fetch client sends JSON, maps status and tolerates empty and non-JSON bodies', async () => {
  const seen: { url: string; init: { method: string; headers: Record<string, string>; body?: string } }[] = [];
  const bodies = ['{"a":1}', '', '<html>'];
  const client = new FetchHttpClient(async (url, init) => {
    seen.push({ url, init });
    return { status: 201, text: async () => bodies.shift() ?? '' };
  });
  const first = await client.send({ method: 'POST', url: 'https://x.test/a', headers: { Accept: 'x' }, body: { k: 'v' } });
  assert.deepEqual(first, { status: 201, json: { a: 1 } });
  assert.equal(seen[0]?.init.body, '{"k":"v"}');
  assert.equal(seen[0]?.init.headers['Content-Type'], 'application/json');
  assert.equal((await client.send({ method: 'GET', url: 'https://x.test/b', headers: {} })).json, null);
  assert.equal((await client.send({ method: 'GET', url: 'https://x.test/c', headers: {} })).json, null);
  assert.equal(seen[1]?.init.body, undefined);
});

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { readLibrarySettings } from '../src/library/library-settings.ts';

let root = '';
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'shelf-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

const writeSettings = (text: string): void => writeFileSync(join(root, 'shelf.yml'), text);

test('no shelf.yml means no relay, no sign-in and nothing revoked', () => {
  assert.deepEqual(readLibrarySettings(root), { relayUrl: null, githubClientId: null, revoked: [] });
});

test('an empty file gives the same defaults', () => {
  writeSettings('');
  assert.deepEqual(readLibrarySettings(root), { relayUrl: null, githubClientId: null, revoked: [] });
});

test('every key is read', () => {
  writeSettings('relay: https://relay.example.org\ngithub:\n  clientId: Iv1.abc\nrevoked:\n  - name: leaky-skill\n    reason: prints tokens to the log\n');
  assert.deepEqual(readLibrarySettings(root), {
    relayUrl: 'https://relay.example.org',
    githubClientId: 'Iv1.abc',
    revoked: [{ name: 'leaky-skill', reason: 'prints tokens to the log' }],
  });
});

test('a revoked entry without a reason names the entry and what was found', () => {
  writeSettings('revoked:\n  - name: leaky-skill\n');
  assert.throws(() => readLibrarySettings(root), /revoked\[0\]\.reason.*undefined.*expected/s);
});

test('revoked that is not a list is refused with the value found', () => {
  writeSettings('revoked: leaky-skill\n');
  assert.throws(() => readLibrarySettings(root), /invalid revoked: found "leaky-skill"/);
});

test('a relay that is not text is refused', () => {
  writeSettings('relay:\n  - a\n');
  assert.throws(() => readLibrarySettings(root), /invalid relay: found \["a"\]/);
});

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DesktopSettingsStore } from '../main/settings/desktop-settings.ts';
import { FileTokenVault } from '../main/settings/file-token-vault.ts';
import { FakeSecretCipher } from './fakes/fake-ports.ts';

function tempFile(name: string): string {
  return join(mkdtempSync(join(tmpdir(), 'settings-')), '.skill-shelf', name);
}

test('settings default to start-at-login off and nothing seen', () => {
  assert.deepEqual(new DesktopSettingsStore(tempFile('desktop.json')).read(), { startAtLogin: false, seenReviewRequests: [] });
});

test('an update is persisted and merged with what was there', () => {
  const store = new DesktopSettingsStore(tempFile('desktop.json'));
  store.update({ startAtLogin: true });
  store.update({ seenReviewRequests: [4, 9] });
  assert.deepEqual(store.read(), { startAtLogin: true, seenReviewRequests: [4, 9] });
});

test('a damaged settings file is an error naming the file and what was found', () => {
  const file = tempFile('desktop.json');
  new DesktopSettingsStore(file).update({});
  writeFileSync(file, 'not json');
  assert.throws(() => new DesktopSettingsStore(file).read(), /desktop\.json is not valid JSON.*not json/);
});

test('unknown or mistyped keys fall back to defaults', () => {
  const file = tempFile('desktop.json');
  new DesktopSettingsStore(file).update({});
  writeFileSync(file, JSON.stringify({ startAtLogin: 'yes', extra: 1, seenReviewRequests: [1, 'x'] }));
  assert.deepEqual(new DesktopSettingsStore(file).read(), { startAtLogin: false, seenReviewRequests: [1] });
});

test('the vault stores the token encrypted, reads it back and clears it', () => {
  const file = tempFile('github-token.bin');
  const vault = new FileTokenVault(file, new FakeSecretCipher());
  assert.equal(vault.load(), null);
  vault.save('gho_secret');
  assert.equal(readFileSync(file, 'utf8').includes('gho_secret'), false);
  assert.equal(vault.load(), 'gho_secret');
  vault.clear();
  assert.equal(existsSync(file), false);
  assert.equal(vault.load(), null);
});

test('without OS encryption the vault refuses to save and writes nothing', () => {
  const file = tempFile('github-token.bin');
  const vault = new FileTokenVault(file, new FakeSecretCipher(false));
  assert.throws(() => vault.save('gho_secret'), /OS encryption is unavailable/);
  assert.equal(existsSync(file), false);
});

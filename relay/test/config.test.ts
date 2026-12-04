import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from '../src/config.ts';

test('refuses to start without a secret, with a sentence naming the variable', () => {
  assert.throws(() => readConfig({}), /SHELF_RELAY_SECRET is not set/);
});

test('defaults the port and parses the allow list', () => {
  const config = readConfig({ SHELF_RELAY_SECRET: 's', SHELF_ALLOWED_LIBRARIES: ' a , b ,' });
  assert.equal(config.port, 8080);
  assert.deepEqual(config.allowedLibraries, ['a', 'b']);
});

test('rejects a PORT that is not a port number', () => {
  assert.throws(() => readConfig({ SHELF_RELAY_SECRET: 's', PORT: 'abc' }), /PORT is "abc"/);
});

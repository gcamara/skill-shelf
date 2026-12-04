import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishEvent } from '../publish-event.ts';
import { LIBRARY, SECRET, startRelay } from './helpers.ts';

test('publishes a signed event the Relay accepts', async () => {
  const relay = await startRelay();
  try {
    const env = { RELAY_URL: relay.url, RELAY_SECRET: SECRET, LIBRARY_URL: LIBRARY, COMMIT: 'abc1234' };
    assert.equal(await publishEvent(env, fetch, new Date()), 202);
    await assert.rejects(publishEvent({ ...env, RELAY_SECRET: 'wrong' }, fetch, new Date()), /401/);
  } finally {
    await relay.stop();
  }
});

test('names the missing variable', async () => {
  await assert.rejects(publishEvent({}, fetch, new Date()), /RELAY_URL is not set/);
});

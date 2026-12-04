import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCESS_TOKEN_URL, DEVICE_CODE_URL, GitHubDeviceFlow } from '../main/github/device-flow.ts';
import type { DeviceGrant } from '../main/ports.ts';
import { FakeHttpClient } from './fakes/fake-github.ts';
import { FakeSleeper } from './fakes/fake-ports.ts';

const START = new Date('2026-03-01T10:00:00.000Z');

function build(http: FakeHttpClient) {
  const sleeper = new FakeSleeper();
  const clock = { now: START };
  sleeper.onSleep = () => { clock.now = new Date(clock.now.getTime() + 1000); };
  return { flow: new GitHubDeviceFlow(http, sleeper, () => clock.now), sleeper };
}

const grant: DeviceGrant = { deviceCode: 'dev', userCode: 'AB-12', verificationUrl: 'https://github.com/login/device', expiresAt: new Date(START.getTime() + 600_000), intervalSeconds: 5 };

test('start asks GitHub for a code with the client id and maps the answer', async () => {
  const http = new FakeHttpClient().on('POST', DEVICE_CODE_URL, { status: 200, json: { device_code: 'dev', user_code: 'AB-12', verification_uri: 'https://github.com/login/device', expires_in: 900, interval: 5 } });
  const { flow } = build(http);
  const result = await flow.start('Iv1.abc');
  assert.deepEqual(http.requests[0]?.body, { client_id: 'Iv1.abc' });
  assert.deepEqual([result.userCode, result.intervalSeconds, result.expiresAt.toISOString()], ['AB-12', 5, '2026-03-01T10:15:00.000Z']);
});

test('start fails naming the client id when GitHub refuses', async () => {
  const http = new FakeHttpClient().on('POST', DEVICE_CODE_URL, { status: 404, json: { message: 'Not Found' } });
  await assert.rejects(build(http).flow.start('Iv1.bad'), /client id "Iv1.bad" \(status 404\)/);
});

test('polling waits the interval, keeps going while pending, honours slow_down and returns the token', async () => {
  const http = new FakeHttpClient().on('POST', ACCESS_TOKEN_URL, { status: 200, json: { error: 'authorization_pending' } }, { status: 200, json: { error: 'slow_down', interval: 10 } }, { status: 200, json: { access_token: 'gho_ok' } });
  const { flow, sleeper } = build(http);
  assert.equal(await flow.awaitToken('Iv1.abc', grant), 'gho_ok');
  assert.deepEqual(sleeper.slept, [5000, 5000, 10000]);
  assert.equal((http.requests[0]?.body as { grant_type: string }).grant_type, 'urn:ietf:params:oauth:grant-type:device_code');
});

test('slow_down without a new interval adds five seconds', async () => {
  const http = new FakeHttpClient().on('POST', ACCESS_TOKEN_URL, { status: 200, json: { error: 'slow_down' } }, { status: 200, json: { access_token: 't' } });
  const { flow, sleeper } = build(http);
  await flow.awaitToken('c', grant);
  assert.deepEqual(sleeper.slept, [5000, 10000]);
});

test('a denied sign-in stops with the error name', async () => {
  const http = new FakeHttpClient().on('POST', ACCESS_TOKEN_URL, { status: 200, json: { error: 'access_denied' } });
  await assert.rejects(build(http).flow.awaitToken('c', grant), /"access_denied"/);
});

test('polling stops at expiry', async () => {
  const http = new FakeHttpClient().on('POST', ACCESS_TOKEN_URL, { status: 200, json: { error: 'authorization_pending' } });
  const short: DeviceGrant = { ...grant, expiresAt: new Date(START.getTime() + 3000), intervalSeconds: 1 };
  await assert.rejects(build(http).flow.awaitToken('c', short), /expired at 2026-03-01T10:00:03.000Z.*AB-12/);
});

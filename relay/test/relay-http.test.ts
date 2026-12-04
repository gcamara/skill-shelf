import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, SECRET, eventBody, publish, readUntil, startRelay } from './helpers.ts';
import { signBody } from '../src/signature.ts';

test('a publish reaches an open subscriber as a library-changed event', async () => {
  const relay = await startRelay();
  try {
    const stream = await fetch(`${relay.url}/events?library=${encodeURIComponent(LIBRARY)}`);
    assert.equal(stream.headers.get('content-type'), 'text/event-stream');
    const reading = readUntil(stream, 'id: abc1234');
    await new Promise((r) => setTimeout(r, 30));
    assert.equal((await publish(relay.url, eventBody('abc1234'))).status, 202);
    const text = await reading;
    assert.match(text, /^: connected/);
    assert.match(text, /event: library-changed\ndata: \{.*"commit":"abc1234".*\}\nid: abc1234/);
  } finally {
    await relay.stop();
  }
});

test('a late subscriber gets the latest event on connect, even with another URL spelling', async () => {
  const relay = await startRelay();
  try {
    await publish(relay.url, eventBody('beef123'));
    const stream = await fetch(`${relay.url}/events?library=${encodeURIComponent('https://GITHUB.com/acme/library/')}`);
    assert.match(await readUntil(stream, 'id: beef123'), /id: beef123/);
  } finally {
    await relay.stop();
  }
});

test('rejects a bad or missing signature with 401', async () => {
  const relay = await startRelay();
  try {
    const body = eventBody('abc1234');
    assert.equal((await publish(relay.url, body, signBody('wrong', body))).status, 401);
    assert.equal((await publish(relay.url, body, '')).status, 401);
  } finally {
    await relay.stop();
  }
});

test('rejects a malformed body with 400 naming the field', async () => {
  const relay = await startRelay();
  try {
    const body = JSON.stringify({ library: LIBRARY, commit: 'zz', publishedAt: new Date().toISOString() });
    const response = await publish(relay.url, body);
    assert.equal(response.status, 400);
    assert.match(await response.text(), /field .{1,2}commit/);
  } finally {
    await relay.stop();
  }
});

test('rejects a publishedAt older than 10 minutes', async () => {
  const relay = await startRelay();
  try {
    const old = new Date(Date.now() - 11 * 60_000).toISOString();
    const response = await publish(relay.url, eventBody('abc1234', old));
    assert.equal(response.status, 400);
    assert.match(await response.text(), /publishedAt/);
  } finally {
    await relay.stop();
  }
});

test('rejects a body over 4 KB with 413', async () => {
  const relay = await startRelay();
  try {
    const body = JSON.stringify({ library: LIBRARY + '/' + 'x'.repeat(5000), commit: 'abc1234', publishedAt: new Date().toISOString() });
    assert.equal((await publish(relay.url, body)).status, 413);
  } finally {
    await relay.stop();
  }
});

test('the allow list gives 403 to publish and subscribe for other Libraries', async () => {
  const relay = await startRelay({ allowedLibraries: ['https://github.com/acme/library'] });
  try {
    const other = eventBody('abc1234', undefined, 'https://github.com/evil/lib.git');
    assert.equal((await publish(relay.url, other)).status, 403);
    assert.equal((await fetch(`${relay.url}/events?library=https://github.com/evil/lib`)).status, 403);
    assert.equal((await publish(relay.url, eventBody('abc1234'))).status, 202);
  } finally {
    await relay.stop();
  }
});

test('answers 503 beyond the connection limit and reports subscribers on /healthz', async () => {
  const relay = await startRelay({ maxConnections: 1 });
  try {
    const first = await fetch(`${relay.url}/events?library=${LIBRARY}`);
    assert.equal((await fetch(`${relay.url}/events?library=${LIBRARY}`)).status, 503);
    const health = await (await fetch(`${relay.url}/healthz`)).json();
    assert.deepEqual(health, { ok: true, subscribers: 1 });
    await first.body?.cancel();
  } finally {
    await relay.stop();
  }
});

test('sends a heartbeat comment while idle', async () => {
  const relay = await startRelay();
  try {
    const stream = await fetch(`${relay.url}/events?library=${LIBRARY}`);
    assert.match(await readUntil(stream, ': heartbeat'), /: heartbeat/);
  } finally {
    await relay.stop();
  }
});

test('missing library parameter is a 400 and unknown paths are 404', async () => {
  const relay = await startRelay();
  try {
    assert.equal((await fetch(`${relay.url}/events`)).status, 400);
    assert.equal((await fetch(`${relay.url}/nope`)).status, 404);
    void SECRET;
  } finally {
    await relay.stop();
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relayEventStream, toLibraryEvent } from '../src/events/library-event-stream.ts';
import type { LibraryEvent } from '../src/contracts.ts';
import { LIBRARY, eventBody, publish, startRelay } from '../relay/test/helpers.ts';

const fast = { initialDelayMs: 20, maxDelayMs: 40, random: () => 0 };

interface Recorder {
  events: LibraryEvent[];
  connected: number;
  disconnected: number;
  listener: { onEvent(e: LibraryEvent): void; onConnected(): void; onDisconnected(): void };
}

function recorder(): Recorder {
  const r: Recorder = {
    events: [], connected: 0, disconnected: 0,
    listener: { onEvent: (e) => r.events.push(e), onConnected: () => { r.connected += 1; }, onDisconnected: () => { r.disconnected += 1; } },
  };
  return r;
}

async function until(check: () => boolean, ms = 3000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!check() && Date.now() < deadline) await new Promise((r) => setTimeout(r, 10));
  assert.ok(check(), 'condition not met in time');
}

test('receives a published event and ignores other Libraries and malformed data', async () => {
  const relay = await startRelay();
  const rec = recorder();
  const sub = relayEventStream(relay.url, LIBRARY, fast).subscribe(rec.listener);
  try {
    await until(() => rec.connected === 1);
    await publish(relay.url, eventBody('abc1234', undefined, 'https://github.com/other/lib.git'));
    await publish(relay.url, eventBody('def5678', undefined, 'https://GitHub.com/acme/library'));
    await until(() => rec.events.length === 1);
    assert.equal(rec.events[0]?.commit, 'def5678');
  } finally {
    sub.close();
    await relay.stop();
  }
});

test('reconnects after the server drops the connection and reports it', async () => {
  const relay = await startRelay();
  const rec = recorder();
  const sub = relayEventStream(relay.url, LIBRARY, fast).subscribe(rec.listener);
  try {
    await until(() => rec.connected === 1);
    relay.server.closeAllConnections();
    await until(() => rec.connected === 2);
    assert.equal(rec.disconnected, 1);
  } finally {
    sub.close();
    await relay.stop();
  }
});

test('close() stops the stream and any reconnecting', async () => {
  const relay = await startRelay();
  const rec = recorder();
  const sub = relayEventStream(relay.url, LIBRARY, fast).subscribe(rec.listener);
  await until(() => rec.connected === 1);
  sub.close();
  await new Promise((r) => setTimeout(r, 100));
  relay.server.closeAllConnections();
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(rec.connected, 1);
  assert.equal(rec.disconnected, 0);
  await relay.stop();
});

test('toLibraryEvent drops malformed data, wrong shapes and other event types', () => {
  const msg = (data: string, event = 'library-changed') => ({ event, data, id: null });
  assert.equal(toLibraryEvent(msg('{not json'), LIBRARY), null);
  assert.equal(toLibraryEvent(msg('null'), LIBRARY), null);
  assert.equal(toLibraryEvent(msg('{"library":1}'), LIBRARY), null);
  assert.equal(toLibraryEvent(msg(eventBody('abc1234'), 'other'), LIBRARY), null);
  assert.equal(toLibraryEvent(msg(eventBody('abc1234')), LIBRARY)?.commit, 'abc1234');
});

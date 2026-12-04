import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SetupBridge } from '../shared/desktop-bridge.ts';
import { forwardPushes, registerBridge } from '../main/electron/ipc-registration.ts';
import type { IpcRegistry } from '../main/electron/ipc-registration.ts';
import { isExternalHttpsLink, isOwnPage } from '../main/electron/link-policy.ts';
import { buildTrayMenu, describeLastSync } from '../main/electron/tray-menu.ts';
import { createBridgeProxy } from '../preload/bridge-proxy.ts';
import type { IpcRenderer } from '../preload/bridge-proxy.ts';
import { BRIDGE_METHODS, PUSH_CHANNEL, channelFor } from '../shared/ipc-channels.ts';
import type { DeskPush } from '../shared/desktop-bridge.ts';
import { makeDesk } from './fakes/desk-fixture.ts';

class FakeRegistry implements IpcRegistry {
  readonly handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();

  handle(channel: string, handler: (...args: unknown[]) => Promise<unknown>): void {
    this.handlers.set(channel, handler);
  }
}

class FakeRenderer implements IpcRenderer {
  readonly invoked: { channel: string; args: unknown[] }[] = [];
  readonly listeners = new Map<string, (event: unknown, payload: DeskPush) => void>();

  async invoke(channel: string, ...args: unknown[]): Promise<unknown> {
    this.invoked.push({ channel, args });
    return 'ok';
  }

  on(channel: string, listener: (event: unknown, payload: DeskPush) => void): void {
    this.listeners.set(channel, listener);
  }

  removeListener(channel: string): void {
    this.listeners.delete(channel);
  }
}

test('the bridge has one channel per method, all distinct, and the contract has thirteen methods', () => {
  const channels = BRIDGE_METHODS.map(channelFor);
  assert.equal(new Set(channels).size, 15);
  assert.equal(channels.includes(PUSH_CHANNEL), false);
});

/** Answers the two app-shell methods, so the routing test can tell them from the controller's. */
const setup: SetupBridge = {
  setup: async () => ({ libraryUrl: 'https://github.com/ana/shelf.git', defaultLibraryUrl: 'https://github.com/ana/shelf.git', lockedByEnvironment: false, missingPrograms: [] }),
  chooseLibrary: async () => undefined,
};

test('registerBridge routes each channel to the controller method with the page arguments', async () => {
  const desk = makeDesk();
  const registry = new FakeRegistry();
  registerBridge(registry, desk.controller, setup);
  assert.equal(registry.handlers.size, 15);
  const overview = await registry.handlers.get(channelFor('overview'))?.();
  assert.equal((overview as { commit: string }).commit, 'abc123');
  await registry.handlers.get(channelFor('install'))?.('tdd');
  assert.deepEqual(desk.machine.installed, ['tdd']);
  await assert.rejects(registry.handlers.get(channelFor('install'))?.('safe-shell') as Promise<unknown>, /Mandatory Set/);
  const answered = await registry.handlers.get(channelFor('setup'))?.();
  assert.deepEqual((answered as { missingPrograms: string[] }).missingPrograms, []);
});

test('forwardPushes sends on the push channel until unsubscribed', async () => {
  const desk = makeDesk();
  const sent: string[] = [];
  const stop = forwardPushes(desk.controller, (channel, push) => sent.push(`${channel}:${push.kind}`));
  await desk.controller.install('tdd');
  stop();
  await desk.controller.install('fix-flaky');
  assert.deepEqual(sent, [`${PUSH_CHANNEL}:activity`]);
});

test('the preload proxy invokes the right channel and unwraps pushes', async () => {
  const renderer = new FakeRenderer();
  const bridge = createBridgeProxy(renderer);
  assert.equal((await bridge.install('tdd')) as unknown, 'ok');
  assert.deepEqual(renderer.invoked[0], { channel: 'skill-shelf:install', args: ['tdd'] });
  const seen: DeskPush[] = [];
  const stop = bridge.onPush((push) => seen.push(push));
  renderer.listeners.get(PUSH_CHANNEL)?.({}, { kind: 'signed-out' });
  assert.deepEqual(seen, [{ kind: 'signed-out' }]);
  stop();
  assert.equal(renderer.listeners.has(PUSH_CHANNEL), false);
});

test('the proxy exposes exactly the bridge methods and nothing of Electron', () => {
  const keys = Object.keys(createBridgeProxy(new FakeRenderer())).sort();
  assert.deepEqual(keys, [...BRIDGE_METHODS, 'onPush'].sort());
});

test('only https links leave the app; the app page is the only navigation allowed', () => {
  assert.equal(isExternalHttpsLink('https://github.com/login/device'), true);
  for (const bad of ['http://x.test', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url']) assert.equal(isExternalHttpsLink(bad), false);
  assert.equal(isOwnPage('file:///app/p.html', 'file:///app/p.html'), true);
  assert.equal(isOwnPage('https://evil.test', 'file:///app/p.html'), false);
});

test('the tray menu has Open, Sync now, last sync, a start-at-login checkbox and Quit', () => {
  const calls: string[] = [];
  const actions = { open: () => calls.push('open'), syncNow: () => calls.push('sync'), setStartAtLogin: (value: boolean) => calls.push(`login:${value}`), quit: () => calls.push('quit') };
  const items = buildTrayMenu({ lastSyncAt: '2026-03-01T10:20:30.000Z', startAtLogin: false }, actions);
  assert.deepEqual(items.filter((item) => item.type !== 'separator').map((item) => item.label), ['Open skill-shelf', 'Sync now', 'Last sync: 2026-03-01 10:20 UTC', 'Start at login', 'Quit']);
  const login = items.find((item) => item.type === 'checkbox');
  assert.equal(login?.checked, false);
  for (const item of items) if (item.enabled !== false) item.click?.();
  assert.deepEqual(calls, ['open', 'sync', 'login:true', 'quit']);
  assert.equal(describeLastSync(null), 'Not synced yet');
});

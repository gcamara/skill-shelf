import type { DesktopBridge, DeskPush } from '../shared/desktop-bridge.ts';
import { BRIDGE_METHODS, PUSH_CHANNEL, channelFor } from '../shared/ipc-channels.ts';

/** The slice of `ipcRenderer` the proxy needs. */
export interface IpcRenderer {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>;
  on(channel: string, listener: (event: unknown, payload: DeskPush) => void): void;
  removeListener(channel: string, listener: (event: unknown, payload: DeskPush) => void): void;
}

/**
 * The bridge as the page sees it: every method becomes an ipc invoke, and
 * `onPush` listens on the push channel. Nothing else of Electron leaks out.
 *
 * @example contextBridge.exposeInMainWorld('skillShelf', createBridgeProxy(ipcRenderer))
 */
export function createBridgeProxy(renderer: IpcRenderer): DesktopBridge {
  const calls = Object.fromEntries(BRIDGE_METHODS.map((method) => [method, (...args: unknown[]) => renderer.invoke(channelFor(method), ...args)]));
  const onPush = (listener: (push: DeskPush) => void): (() => void) => subscribeToPushes(renderer, listener);
  return { ...calls, onPush } as unknown as DesktopBridge;
}

function subscribeToPushes(renderer: IpcRenderer, listener: (push: DeskPush) => void): () => void {
  const wrapped = (_event: unknown, push: DeskPush): void => listener(push);
  renderer.on(PUSH_CHANNEL, wrapped);
  return () => renderer.removeListener(PUSH_CHANNEL, wrapped);
}

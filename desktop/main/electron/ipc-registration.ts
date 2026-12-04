import type { DesktopBridge, DeskPush } from '../../shared/desktop-bridge.ts';
import { BRIDGE_METHODS, PUSH_CHANNEL, channelFor } from '../../shared/ipc-channels.ts';

/** The slice of `ipcMain` this app uses, so registration is testable without Electron. */
export interface IpcRegistry {
  handle(channel: string, handler: (...args: unknown[]) => Promise<unknown>): void;
}

/**
 * Registers one channel per bridge method. Arguments arrive from the page, so
 * they are passed through untouched to the controller, which validates names.
 *
 * @example registerBridge(ipcMain, controller)
 */
export function registerBridge(registry: IpcRegistry, bridge: DesktopBridge): void {
  for (const method of BRIDGE_METHODS) {
    registry.handle(channelFor(method), async (...args: unknown[]) => {
      const call = bridge[method] as (...values: unknown[]) => Promise<unknown>;
      return call.apply(bridge, args);
    });
  }
}

/**
 * Forwards every push to `send` on the push channel; returns the unsubscribe.
 *
 * @example const stop = forwardPushes(bridge, (channel, push) => window.webContents.send(channel, push))
 */
export function forwardPushes(bridge: DesktopBridge, send: (channel: string, push: DeskPush) => void): () => void {
  return bridge.onPush((push) => send(PUSH_CHANNEL, push));
}

// Channel names shared by the main process and the preload script. Type-only
// apart from the two constants, which the bundler inlines into both.

import type { DesktopBridge } from './desktop-bridge.ts';

export type BridgeMethodName = Exclude<keyof DesktopBridge, 'onPush'>;

/** One ipc channel per bridge method, in the order of the contract. */
export const BRIDGE_METHODS: readonly BridgeMethodName[] = [
  'overview',
  'catalog',
  'skillMarkdown',
  'skillFolderUrl',
  'install',
  'remove',
  'syncNow',
  'activity',
  'beginSignIn',
  'signOut',
  'pullRequests',
  'propose',
  'approve',
  'setup',
  'chooseLibrary',
];

/**
 * @example channelFor('install') // 'skill-shelf:install'
 */
export function channelFor(method: BridgeMethodName): string {
  return `skill-shelf:${method}`;
}

/** The one channel on which the main process pushes `DeskPush` values. */
export const PUSH_CHANNEL = 'skill-shelf:push';

/** The name under which the preload script exposes the bridge on `window`. */
export const BRIDGE_GLOBAL_NAME = 'skillShelf';

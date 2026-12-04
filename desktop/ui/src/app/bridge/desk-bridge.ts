import { InjectionToken, isDevMode } from '@angular/core';
import type { DesktopBridge } from '../../../../shared/desktop-bridge.ts';
import { SampleDeskBridge } from './sample-desk-bridge';

export type {
  ActivityEntry,
  ActivityKind,
  CatalogEntry,
  DeskOverview,
  DeskPush,
  DesktopBridge,
  DeviceSignIn,
  ProposedChange,
  PullRequestSummary,
  SignedInPerson,
  ToolStatus,
} from '../../../../shared/desktop-bridge.ts';
export type { Tier, ToolId } from '../../../../../src/contracts.ts';

/** The name the preload script exposes the bridge under (shared/ipc-channels.ts). */
const BRIDGE_GLOBAL_NAME = 'skillShelf';

/**
 * The only way the interface reaches the machine. Components inject this token and never touch
 * `window`.
 *
 * @example private readonly bridge = inject(DESK_BRIDGE);
 */
export const DESK_BRIDGE = new InjectionToken<DesktopBridge>('DESK_BRIDGE', { providedIn: 'root', factory: bridgeOfThisWindow });

function bridgeOfThisWindow(): DesktopBridge {
  const exposed = (window as unknown as Record<string, DesktopBridge | undefined>)[BRIDGE_GLOBAL_NAME];
  if (exposed !== undefined) return exposed;
  // `ng serve` in a browser has no preload script; the sample bridge stands in for it there only
  if (isDevMode()) return new SampleDeskBridge();
  throw new Error(`window.${BRIDGE_GLOBAL_NAME} is ${typeof exposed}; expected the DesktopBridge the preload script exposes.`);
}

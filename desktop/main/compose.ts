import { join } from 'node:path';
import type { LibraryEventStream } from '../../src/contracts.ts';
import type { SignedInPerson } from '../shared/desktop-bridge.ts';
import { ActivityLog } from './activity/activity-log.ts';
import { ActivityRecorder } from './activity/activity-recorder.ts';
import { SyncReporter } from './activity/sync-reporter.ts';
import { DeskController } from './controller/desk-controller.ts';
import { DeskRuntime } from './controller/desk-runtime.ts';
import { PushHub } from './controller/push-hub.ts';
import { RelayStatus } from './controller/relay-status.ts';
import { ReviewWatcher } from './controller/review-watcher.ts';
import { SignInService } from './controller/sign-in-service.ts';
import { SnapshotCache } from './controller/snapshot-cache.ts';
import type { DeviceFlowGateway, GitHubGateway, LibraryReader, LoginItemControl, Logger, MachineState, MachineSync, Notifier, Timers, TokenVault } from './ports.ts';
import { DesktopSettingsStore } from './settings/desktop-settings.ts';
import { SyncCoordinator } from './sync/sync-coordinator.ts';

/** Everything the app needs from outside; real adapters in production, fakes in tests and `--smoke`. */
export interface DeskPorts {
  libraryUrl: string;
  /** The folder that holds `.skill-shelf/`. */
  homeDirectory: string;
  reader: LibraryReader;
  machine: MachineState;
  sync: MachineSync;
  github: GitHubGateway;
  deviceFlow: DeviceFlowGateway;
  vault: TokenVault;
  notifier: Notifier;
  loginItem: LoginItemControl;
  timers: Timers;
  logger: Logger;
  openStream: (relayUrl: string, libraryUrl: string) => LibraryEventStream;
  now: () => Date;
}

export interface DeskComposition {
  controller: DeskController;
  runtime: DeskRuntime;
  push: PushHub;
}

/**
 * Wires the ports into the controller and its runtime. Nothing starts until
 * `runtime.start()`.
 *
 * @example const { controller, runtime } = composeDesk(ports); await runtime.start()
 */
export function composeDesk(ports: DeskPorts): DeskComposition {
  const shelfFolder = join(ports.homeDirectory, '.skill-shelf');
  const push = new PushHub();
  const log = new ActivityLog(join(shelfFolder, 'activity.jsonl'));
  const recorder = new ActivityRecorder(log, push);
  const settings = new DesktopSettingsStore(join(shelfFolder, 'desktop.json'));
  const cache = new SnapshotCache(ports.reader);
  const relay = new RelayStatus();
  const nextId = createIdFactory(ports.now);
  const holder: { runtime: DeskRuntime | null } = { runtime: null };
  const coordinator = new SyncCoordinator({
    sync: ports.sync,
    listener: new SyncReporter({ recorder, notifier: ports.notifier, now: ports.now, nextId }),
    timers: ports.timers,
    now: ports.now,
    onFinished: () => void holder.runtime?.afterSync(),
  });
  const signIn = new SignInService({
    flow: ports.deviceFlow,
    vault: ports.vault,
    github: ports.github,
    logger: ports.logger,
    onChange: (person) => onSignInChange(push, holder, person),
  });
  const controller = new DeskController({ libraryUrl: ports.libraryUrl, cache, machine: ports.machine, github: ports.github, signIn, coordinator, log, recorder, push, relay, settings, loginItem: ports.loginItem, now: ports.now, nextId });
  const reviews = new ReviewWatcher({ github: ports.github, settings, recorder, notifier: ports.notifier, logger: ports.logger, now: ports.now, nextId });
  holder.runtime = new DeskRuntime({ libraryUrl: ports.libraryUrl, controller, coordinator, cache, relay, reviews, signIn, logger: ports.logger, timers: ports.timers, openStream: ports.openStream });
  return { controller, runtime: holder.runtime, push };
}

function onSignInChange(push: PushHub, holder: { runtime: DeskRuntime | null }, person: SignedInPerson | null): void {
  push.emit(person === null ? { kind: 'signed-out' } : { kind: 'signed-in', person });
  if (person !== null) void holder.runtime?.checkReviews();
}

/**
 * Ids that sort by time and never repeat within a run.
 *
 * @example const next = createIdFactory(() => new Date()); next() // '1767225600000-1'
 */
export function createIdFactory(now: () => Date): () => string {
  let counter = 0;
  return () => {
    counter += 1;
    return `${now().getTime()}-${counter}`;
  };
}

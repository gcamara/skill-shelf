import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { composeDesk } from '../../main/compose.ts';
import type { DeskComposition, DeskPorts } from '../../main/compose.ts';
import { FakeDeviceFlow, FakeGitHubGateway } from './fake-github.ts';
import { FakeLibraryReader, FakeMachineState } from './fake-library.ts';
import { FakeEventStream, FakeLoginItem, FakeMachineSync, FakeNotifier, ManualTimers, MemoryTokenVault, RecordingLogger } from './fake-ports.ts';

export interface DeskFixture extends DeskComposition {
  home: string;
  reader: FakeLibraryReader;
  machine: FakeMachineState;
  sync: FakeMachineSync;
  github: FakeGitHubGateway;
  deviceFlow: FakeDeviceFlow;
  vault: MemoryTokenVault;
  notifier: FakeNotifier;
  loginItem: FakeLoginItem;
  timers: ManualTimers;
  logger: RecordingLogger;
  streams: FakeEventStream[];
  ports: DeskPorts;
}

/** A whole app on fakes in a fresh temp home; tests change the fakes, then act on `controller` or `runtime`. */
export function makeDesk(): DeskFixture {
  const home = mkdtempSync(join(tmpdir(), 'skill-shelf-desk-'));
  const streams: FakeEventStream[] = [];
  const fakes = {
    reader: new FakeLibraryReader(),
    machine: new FakeMachineState(),
    sync: new FakeMachineSync(),
    github: new FakeGitHubGateway(),
    deviceFlow: new FakeDeviceFlow(),
    vault: new MemoryTokenVault(),
    notifier: new FakeNotifier(),
    loginItem: new FakeLoginItem(),
    timers: new ManualTimers(),
    logger: new RecordingLogger(),
  };
  const ports: DeskPorts = {
    libraryUrl: 'https://github.com/acme/shelf.git',
    homeDirectory: home,
    ...fakes,
    openStream: () => {
      const stream = new FakeEventStream();
      streams.push(stream);
      return stream;
    },
    now: () => new Date('2026-03-01T10:00:00.000Z'),
  };
  return { ...composeDesk(ports), ...fakes, home, streams, ports };
}

/** Lets queued promise callbacks run; the coordinator's loop needs a few turns. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) await new Promise<void>((resolve) => setImmediate(resolve));
}

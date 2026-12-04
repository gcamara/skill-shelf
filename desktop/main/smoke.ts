import { ActivityLog } from './activity/activity-log.ts';
import { composeDesk } from './compose.ts';
import type { DeskPorts } from './compose.ts';
import { FakeDeviceFlow, FakeGitHubGateway } from '../test/fakes/fake-github.ts';
import { FakeLibraryReader, FakeMachineState } from '../test/fakes/fake-library.ts';
import { FakeEventStream, FakeLoginItem, FakeMachineSync, FakeNotifier, FakeSecretCipher, ManualTimers, MemoryTokenVault, RecordingLogger } from '../test/fakes/fake-ports.ts';

/**
 * `--smoke`: builds the whole app against fakes inside a temp home, prints one
 * JSON line and returns. No tray, no window, no login item, no network, no
 * timers started. Fakes come from the test folder on purpose: the smoke run
 * proves the composition works, not the adapters.
 *
 * @example await runSmoke({ SKILL_SHELF_HOME_DIR: '/tmp/smoke-home' }, console.log)
 * @throws Error when SKILL_SHELF_HOME_DIR is unset, so a smoke run can never touch a real home.
 */
export async function runSmoke(env: NodeJS.ProcessEnv, print: (line: string) => void): Promise<void> {
  const home = env['SKILL_SHELF_HOME_DIR'];
  if (home === undefined || home === '') throw new Error('The --smoke run needs SKILL_SHELF_HOME_DIR pointing at a temporary folder; found nothing set.');
  const { controller } = composeDesk(smokePorts(home));
  const overview = await controller.overview();
  const catalog = await controller.catalog();
  const history = new ActivityLog(`${home}/.skill-shelf/activity.jsonl`).readNewestFirst();
  print(JSON.stringify({ smoke: true, ok: true, commit: overview.commit, tools: overview.tools.length, catalog: catalog.length, history: history.length, cipher: new FakeSecretCipher().isAvailable() }));
}

function smokePorts(homeDirectory: string): DeskPorts {
  return {
    libraryUrl: 'https://github.com/acme/shelf.git',
    homeDirectory,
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
    openStream: () => new FakeEventStream(),
    now: () => new Date(),
  };
}

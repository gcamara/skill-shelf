import { homedir } from 'node:os';
import { join } from 'node:path';
import type { AgentTarget, LibrarySource, PluginHost } from '../../src/contracts.ts';
import type { CommandContext } from '../../src/commands/command-context.ts';
import { runSync } from '../../src/commands/sync-command.ts';
import { relayEventStream } from '../../src/events/library-event-stream.ts';
import { GitLibrarySource, LocalLibrarySource } from '../../src/library/git-library-source.ts';
import { ProcessGitRunner } from '../../src/library/git-runner.ts';
import { ownersOf } from '../../src/library/item-owners.ts';
import { readLibrarySettings } from '../../src/library/library-settings.ts';
import { ChildProcessRunner } from '../../src/mandatory/process-runner.ts';
import { ClaudeCodePluginHost } from '../../src/mandatory/claude-code-plugin-host.ts';
import { CodexPluginHost } from '../../src/mandatory/codex-plugin-host.ts';
import { allTargets } from '../../src/targets/detect-targets.ts';
import { CliLibraryReader } from './adapters/cli-library-reader.ts';
import { CliMachineState } from './adapters/cli-machine-state.ts';
import { CliMachineSync } from './cli-machine-sync.ts';
import type { DeskPorts } from './compose.ts';
import { GitHubDeviceFlow } from './github/device-flow.ts';
import { FetchHttpClient } from './github/fetch-http-client.ts';
import { GitHubApi } from './github/github-api.ts';
import { LocalLibraryGateway } from './github/local-library-gateway.ts';
import { parseRepositoryRef } from './github/repository-ref.ts';
import { RestGitHubGateway } from './github/rest-gateway.ts';
import type { LoginItemControl, Logger, Notifier, SecretCipher, Sleeper, TimerHandle, Timers } from './ports.ts';
import { FileTokenVault } from './settings/file-token-vault.ts';

// Same default as the CLI's `--library` (src/main.ts keeps it private).
export const DEFAULT_LIBRARY_URL = 'https://github.com/gcamara/skill-shelf.git';

/** What only Electron can provide, handed in by the entry point. */
export interface PlatformPorts {
  notifier: Notifier;
  loginItem: LoginItemControl;
  cipher: SecretCipher;
}

/**
 * The real adapters over the CLI, GitHub and the platform. `SKILL_SHELF_HOME_DIR`
 * redirects every file the app touches, which is how tests and the smoke run
 * stay off the owner's real folders.
 *
 * @example const ports = buildRealPorts(process.env, platform)
 */
export function buildRealPorts(env: NodeJS.ProcessEnv, platform: PlatformPorts): DeskPorts {
  const override = env['SKILL_SHELF_HOME_DIR'];
  const homeDirectory = override !== undefined && override !== '' ? override : homedir();
  const libraryUrl = env['SKILL_SHELF_LIBRARY'] ?? DEFAULT_LIBRARY_URL;
  const targets = allTargets(homeDirectory);
  const base = { library: chooseSource(libraryUrl, homeDirectory), libraryUrl, ref: 'main', scope: 'user' as const, projectRoot: homeDirectory, homeDirectory, pluginHosts: [] as PluginHost[], now: () => new Date() };
  const now = base.now;
  const vault = new FileTokenVault(join(homeDirectory, '.skill-shelf', 'github-token.bin'), platform.cipher);
  const api = new GitHubApi(new FetchHttpClient(fetchFunction), vault);
  return {
    libraryUrl,
    homeDirectory,
    reader: new CliLibraryReader(base.library, libraryUrl, base.ref, { readSettings: readLibrarySettings, ownersOf }),
    machine: new CliMachineState(base, targets),
    sync: new CliMachineSync(() => runSync(syncContext(base, targets), { dryRun: false })),
    github: isLocalFolder(libraryUrl) ? new LocalLibraryGateway(libraryUrl) : new RestGitHubGateway(api, parseRepositoryRef(libraryUrl), now),
    deviceFlow: new GitHubDeviceFlow(new FetchHttpClient(fetchFunction), realSleeper(), now),
    vault,
    notifier: platform.notifier,
    loginItem: platform.loginItem,
    timers: realTimers(),
    logger: jsonLogger(),
    openStream: relayEventStream,
    now,
  };
}

function syncContext(base: Omit<CommandContext, 'targets' | 'print'>, targets: AgentTarget[]): CommandContext {
  const runner = new ChildProcessRunner();
  const pluginHosts: PluginHost[] = [new ClaudeCodePluginHost(runner), new CodexPluginHost(runner)];
  return { ...base, pluginHosts, targets: targets.filter((target) => target.isDetected()), print: () => undefined };
}

function chooseSource(libraryUrl: string, home: string): LibrarySource {
  const git = new ProcessGitRunner();
  return isLocalFolder(libraryUrl) ? new LocalLibrarySource(git) : new GitLibrarySource(git, join(home, '.skill-shelf', 'cache'));
}

/**
 * True when the Library is a folder on this machine instead of a git URL.
 *
 * @example isLocalFolder('C:/work/my-library') // true
 */
export function isLocalFolder(libraryUrl: string): boolean {
  return libraryUrl.startsWith('/') || /^[A-Za-z]:[\\/]/.test(libraryUrl);
}

const fetchFunction = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => fetch(url, init);

function realTimers(): Timers {
  return {
    every(milliseconds: number, task: () => void): TimerHandle {
      const handle = setInterval(task, milliseconds);
      return { cancel: () => clearInterval(handle) };
    },
  };
}

function realSleeper(): Sleeper {
  return { sleep: (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds)) };
}

function jsonLogger(): Logger {
  return { warn: (event, fields) => console.error(JSON.stringify({ level: 'warn', event, ...fields })) };
}

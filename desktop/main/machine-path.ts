import { execFileSync } from 'node:child_process';
import { delimiter, join } from 'node:path';

/** How long the login shell may take to print its PATH before the app goes on without it. */
const SHELL_DEADLINE_MS = 3000;

/**
 * The PATH the app should search: its own, then the login shell's, then the folders where
 * `claude`, `codex` and Homebrew's git usually live. An app opened from the Finder or a
 * desktop launcher gets only the system folders, so without this the Tools look uninstalled.
 *
 * @example widenedPath('/usr/bin:/bin', '/opt/homebrew/bin:/usr/bin', '/Users/ana', ':') // '/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin:/Users/ana/.local/bin:...'
 */
export function widenedPath(current: string, fromLoginShell: string, home: string, separator: string): string {
  const usual = ['/opt/homebrew/bin', '/usr/local/bin', join(home, '.local', 'bin'), join(home, '.claude', 'local'), join(home, '.npm-global', 'bin'), join(home, '.bun', 'bin')];
  const folders = [...current.split(separator), ...fromLoginShell.split(separator), ...usual].filter((folder) => folder !== '');
  return [...new Set(folders)].join(separator);
}

/**
 * Widens `env.PATH` in place on macOS and Linux. Windows hands every program the full PATH
 * already, so nothing changes there.
 *
 * @example widenPathOfThisProcess(process.env, process.platform, homedir())
 */
export function widenPathOfThisProcess(env: NodeJS.ProcessEnv, platform: NodeJS.Platform, home: string): void {
  if (platform === 'win32') return;
  env['PATH'] = widenedPath(env['PATH'] ?? '', loginShellPath(env['SHELL']), home, delimiter);
}

function loginShellPath(shell: string | undefined): string {
  if (shell === undefined || shell === '') return '';
  try {
    // -l reads the profile where nvm, Homebrew and the Tools' installers add themselves
    return execFileSync(shell, ['-lc', 'printf %s "$PATH"'], { encoding: 'utf8', timeout: SHELL_DEADLINE_MS, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    // a shell that is slow or prints an error is no reason to keep the app from opening
    return '';
  }
}

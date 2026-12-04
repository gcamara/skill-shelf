import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { InstallLock, Installation, Scope, ToolId } from '../contracts.ts';

/**
 * Where the lockfile of a Scope lives.
 *
 * @example lockFilePath('user', '/repo', '/home/ana') // '/home/ana/.skill-shelf/lock.json'
 */
export function lockFilePath(scope: Scope, projectRoot: string, homeDirectory: string): string {
  if (scope === 'user') return join(homeDirectory, '.skill-shelf', 'lock.json');
  return join(projectRoot, '.skill-shelf.lock.json');
}

/**
 * Reads the lockfile; a missing file is an empty lock, a corrupt one is an error.
 *
 * @example readInstallLock('/home/ana/.skill-shelf/lock.json').installations.length // 0
 */
export function readInstallLock(file: string): InstallLock {
  if (!existsSync(file)) return { version: 1, installations: [] };
  const text = readFileSync(file, 'utf8');
  return parseInstallLock(file, text);
}

function parseInstallLock(file: string, text: string): InstallLock {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Lockfile ${file} is not valid JSON; expected {"version":1,"installations":[...]}, found: ${text.slice(0, 80)}`);
  }
  if (!isInstallLock(parsed)) {
    throw new Error(`Lockfile ${file} has the wrong shape; expected {"version":1,"installations":[...]}, found: ${JSON.stringify(parsed).slice(0, 80)}`);
  }
  return parsed;
}

function isInstallLock(value: unknown): value is InstallLock {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { version?: unknown; installations?: unknown };
  return candidate.version === 1 && Array.isArray(candidate.installations);
}

/**
 * Writes the lockfile atomically (temp file + rename), entries sorted so the
 * committed Project Scope file produces stable diffs.
 *
 * @example writeInstallLock(file, withInstallation(lock, installation))
 */
export function writeInstallLock(file: string, lock: InstallLock): void {
  mkdirSync(dirname(file), { recursive: true });
  const sorted: InstallLock = { version: 1, installations: [...lock.installations].sort(byNameThenTool) };
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(sorted, null, 2)}\n`);
  renameSync(temporary, file);
}

function byNameThenTool(a: Installation, b: Installation): number {
  if (a.name !== b.name) return a.name < b.name ? -1 : 1;
  if (a.tool === b.tool) return 0;
  return a.tool < b.tool ? -1 : 1;
}

/**
 * @example findInstallation(lock, 'open-pull-request', 'codex') // Installation | null
 */
export function findInstallation(lock: InstallLock, name: string, tool: ToolId): Installation | null {
  return lock.installations.find((entry) => entry.name === name && entry.tool === tool) ?? null;
}

/**
 * Returns a new lock where the entry for the same name and tool is replaced (or added).
 *
 * @example withInstallation(lock, installation).installations.length
 */
export function withInstallation(lock: InstallLock, installation: Installation): InstallLock {
  const others = withoutInstallation(lock, installation.name, installation.tool).installations;
  return { version: 1, installations: [...others, installation] };
}

/**
 * Returns a new lock without the entry for that name and tool.
 *
 * @example withoutInstallation(lock, 'open-pull-request', 'codex')
 */
export function withoutInstallation(lock: InstallLock, name: string, tool: ToolId): InstallLock {
  const kept = lock.installations.filter((entry) => !(entry.name === name && entry.tool === tool));
  return { version: 1, installations: kept };
}

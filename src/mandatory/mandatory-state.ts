import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ToolId } from '../contracts.ts';

/** Per Tool: Skill name -> Revision of what was last delivered through the plugin. */
export type MandatoryState = Partial<Record<ToolId, Record<string, string>>>;

interface StateFile {
  version: 1;
  tools: MandatoryState;
}

/**
 * Where the record of delivered Mandatory Set content lives.
 *
 * @example mandatoryStateFile('/home/ana/.skill-shelf') // '/home/ana/.skill-shelf/mandatory-state.json'
 */
export function mandatoryStateFile(shelfHome: string): string {
  return join(shelfHome, 'mandatory-state.json');
}

/**
 * Reads what was last delivered to each Tool; a missing file means nothing was.
 *
 * @example readMandatoryState('/home/ana/.skill-shelf')['codex'] // { alpha: 'f3a9…' }
 */
export function readMandatoryState(shelfHome: string): MandatoryState {
  const file = mandatoryStateFile(shelfHome);
  if (!existsSync(file)) return {};
  const text = readFileSync(file, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Mandatory state ${file} is not valid JSON; expected {"version":1,"tools":{...}}, found: ${text.slice(0, 80)}`);
  }
  if (!isStateFile(parsed)) {
    throw new Error(`Mandatory state ${file} has the wrong shape; expected {"version":1,"tools":{...}}, found: ${text.slice(0, 80)}`);
  }
  return parsed.tools;
}

function isStateFile(value: unknown): value is StateFile {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { version?: unknown; tools?: unknown };
  return candidate.version === 1 && typeof candidate.tools === 'object' && candidate.tools !== null;
}

/**
 * Writes the record atomically (temp file + rename).
 *
 * @example writeMandatoryState('/home/ana/.skill-shelf', { codex: { alpha: 'f3a9…' } })
 */
export function writeMandatoryState(shelfHome: string, state: MandatoryState): void {
  const file = mandatoryStateFile(shelfHome);
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  const content: StateFile = { version: 1, tools: state };
  writeFileSync(temporary, `${JSON.stringify(content, null, 2)}\n`);
  renameSync(temporary, file);
}

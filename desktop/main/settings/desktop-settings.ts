import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface DesktopSettings {
  /** Off until the person turns it on in the app. */
  startAtLogin: boolean;
  /** Pull request numbers already raised as "waits on you", so a restart does not repeat them. */
  seenReviewRequests: number[];
}

const DEFAULTS: DesktopSettings = { startAtLogin: false, seenReviewRequests: [] };

/**
 * `<home>/.skill-shelf/desktop.json`. A missing file means the defaults; a
 * damaged one is an error naming the file, not silently reset.
 *
 * @example new DesktopSettingsStore(file).update({ startAtLogin: true })
 */
export class DesktopSettingsStore {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  read(): DesktopSettings {
    if (!existsSync(this.file)) return { ...DEFAULTS };
    const text = readFileSync(this.file, 'utf8');
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Settings file ${this.file} is not valid JSON; expected {"startAtLogin":false,...}, found: ${text.slice(0, 80)}`);
    }
    return { ...DEFAULTS, ...pickKnown(parsed) };
  }

  update(change: Partial<DesktopSettings>): DesktopSettings {
    const next = { ...this.read(), ...change };
    mkdirSync(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`);
    renameSync(temporary, this.file);
    return next;
  }
}

function pickKnown(value: unknown): Partial<DesktopSettings> {
  if (typeof value !== 'object' || value === null) return {};
  const candidate = value as { startAtLogin?: unknown; seenReviewRequests?: unknown };
  const picked: Partial<DesktopSettings> = {};
  if (typeof candidate.startAtLogin === 'boolean') picked.startAtLogin = candidate.startAtLogin;
  if (Array.isArray(candidate.seenReviewRequests)) picked.seenReviewRequests = candidate.seenReviewRequests.filter((n): n is number => typeof n === 'number');
  return picked;
}

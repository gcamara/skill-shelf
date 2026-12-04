import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ActivityEntry } from '../../shared/desktop-bridge.ts';

export const ACTIVITY_LIMIT = 500;

/**
 * Append-only history of what happened on this machine, one JSON object per
 * line, capped so the file cannot grow without bound.
 *
 * @example new ActivityLog('/home/ana/.skill-shelf/activity.jsonl').readNewestFirst()
 */
export class ActivityLog {
  private readonly file: string;
  private readonly limit: number;

  constructor(file: string, limit: number = ACTIVITY_LIMIT) {
    this.file = file;
    this.limit = limit;
  }

  append(entries: ActivityEntry[]): void {
    if (entries.length === 0) return;
    const kept = [...this.readOldestFirst(), ...entries].slice(-this.limit);
    mkdirSync(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${process.pid}.tmp`;
    writeFileSync(temporary, kept.map((entry) => JSON.stringify(entry)).join('\n') + '\n');
    renameSync(temporary, this.file);
  }

  readNewestFirst(): ActivityEntry[] {
    return this.readOldestFirst().reverse();
  }

  private readOldestFirst(): ActivityEntry[] {
    if (!existsSync(this.file)) return [];
    return readFileSync(this.file, 'utf8').split('\n').filter((line) => line.trim() !== '').flatMap(parseLine);
  }
}

// A half-written or hand-damaged line must not hide the rest of the history.
function parseLine(line: string): ActivityEntry[] {
  try {
    return [JSON.parse(line) as ActivityEntry];
  } catch {
    return [];
  }
}

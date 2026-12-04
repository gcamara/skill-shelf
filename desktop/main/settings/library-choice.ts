import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseRepositoryRef } from '../github/repository-ref.ts';

export interface LibraryChoice {
  libraryUrl: string;
  /** True when the SKILL_SHELF_LIBRARY variable decided, so a saved choice is ignored. */
  lockedByEnvironment: boolean;
}

/**
 * Which Library this run uses: the SKILL_SHELF_LIBRARY variable, else what Settings saved on
 * this machine, else the Library the app ships with.
 *
 * @example pickLibrary({}, null, DEFAULT_LIBRARY_URL) // { libraryUrl: DEFAULT_LIBRARY_URL, lockedByEnvironment: false }
 */
export function pickLibrary(env: NodeJS.ProcessEnv, saved: string | null, shipped: string): LibraryChoice {
  const forced = env['SKILL_SHELF_LIBRARY'];
  if (forced !== undefined && forced !== '') return { libraryUrl: forced, lockedByEnvironment: true };
  return { libraryUrl: saved ?? shipped, lockedByEnvironment: false };
}

/**
 * True when the Library is a folder on this machine instead of a git URL.
 *
 * @example isLocalFolder('C:/work/my-library') // true
 */
export function isLocalFolder(libraryUrl: string): boolean {
  return libraryUrl.startsWith('/') || /^[A-Za-z]:[\\/]/.test(libraryUrl);
}

/**
 * What a person typed in Settings, trimmed, when it can be a Library: a GitHub repository URL
 * or a folder that exists.
 *
 * @example acceptedLibraryUrl(' https://github.com/ana/shelf.git ', existsSync) // 'https://github.com/ana/shelf.git'
 * @throws Error naming the text when it is neither.
 */
export function acceptedLibraryUrl(typed: string, folderExists: (path: string) => boolean): string {
  const libraryUrl = typed.trim();
  if (!isLocalFolder(libraryUrl)) {
    parseRepositoryRef(libraryUrl);
    return libraryUrl;
  }
  if (folderExists(libraryUrl)) return libraryUrl;
  throw new Error(`Library folder "${libraryUrl}" does not exist; expected a folder on this machine or https://github.com/<owner>/<repo>.git.`);
}

/**
 * The one choice the app keeps for itself on a machine: which Library it shows. A JSON file
 * beside the Library cache; unreadable or missing means nothing was chosen.
 *
 * @example new SavedLibraryFile('/home/ana/.skill-shelf/desktop-settings.json').save('https://github.com/ana/shelf.git')
 */
export class SavedLibraryFile {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  load(): string | null {
    if (!existsSync(this.file)) return null;
    try {
      const saved = (JSON.parse(readFileSync(this.file, 'utf8')) as { libraryUrl?: unknown }).libraryUrl;
      return typeof saved === 'string' && saved !== '' ? saved : null;
    } catch {
      // hand-edited into something that is not JSON; the shipped Library is a safe answer
      return null;
    }
  }

  save(libraryUrl: string): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, `${JSON.stringify({ libraryUrl }, null, 2)}\n`);
  }
}

import type { DeskSetup, SetupBridge } from '../shared/desktop-bridge.ts';
import { acceptedLibraryUrl } from './settings/library-choice.ts';
import type { LibraryChoice } from './settings/library-choice.ts';

/** Programs the app starts by name. Without git it cannot fetch a Library at all. */
const NEEDED_PROGRAMS = ['git'] as const;

export interface SetupDeskDeps {
  choice: LibraryChoice;
  shippedLibraryUrl: string;
  saveLibrary: (libraryUrl: string) => void;
  folderExists: (path: string) => boolean;
  /** True when `<program> --version` runs on this machine. */
  programRuns: (program: string) => boolean;
  /** Starts the app again; the adapters are built once per run, around one Library. */
  restart: () => void;
}

/**
 * The app's own settings as the interface sees them: which Library this run uses, whether it
 * can be changed here, and what the machine lacks.
 *
 * @example await new SetupDesk(deps).chooseLibrary('https://github.com/ana/shelf.git')
 */
export class SetupDesk implements SetupBridge {
  private readonly deps: SetupDeskDeps;

  constructor(deps: SetupDeskDeps) {
    this.deps = deps;
  }

  async setup(): Promise<DeskSetup> {
    const { choice, shippedLibraryUrl, programRuns } = this.deps;
    return { ...choice, defaultLibraryUrl: shippedLibraryUrl, missingPrograms: NEEDED_PROGRAMS.filter((program) => !programRuns(program)) };
  }

  async chooseLibrary(libraryUrl: string): Promise<void> {
    if (this.deps.choice.lockedByEnvironment) {
      throw new Error(`Cannot change the Library to "${String(libraryUrl)}": SKILL_SHELF_LIBRARY is set to "${this.deps.choice.libraryUrl}"; expected that variable to be unset.`);
    }
    if (typeof libraryUrl !== 'string') throw new Error(`Library is ${typeof libraryUrl}; expected the text of a GitHub repository URL or a folder path.`);
    this.deps.saveLibrary(acceptedLibraryUrl(libraryUrl, this.deps.folderExists));
    this.deps.restart();
  }
}

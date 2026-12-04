import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogSkill, LibrarySettings, LibrarySource } from '../../../src/contracts.ts';
import { readCatalog } from '../../../src/library/skill-catalog.ts';
import { installableSkills } from '../../../src/library/skill-name.ts';
import type { LibraryReader, LibrarySnapshot } from '../ports.ts';

/** The two library readers another batch is finishing, injected so this adapter is testable now. */
export interface LibraryFileReaders {
  readSettings(libraryRoot: string): LibrarySettings;
  ownersOf(libraryRoot: string, skillRelativePath: string): string[];
}

/**
 * Reads the Library the way the CLI does: fetch the checkout, read the
 * catalogue (dropping Skills whose Name is unsafe), the settings and the Owners.
 *
 * @example const snapshot = await new CliLibraryReader(source, url, 'main', readers).read()
 */
export class CliLibraryReader implements LibraryReader {
  private readonly source: LibrarySource;
  private readonly libraryUrl: string;
  private readonly ref: string;
  private readonly readers: LibraryFileReaders;

  constructor(source: LibrarySource, libraryUrl: string, ref: string, readers: LibraryFileReaders) {
    this.source = source;
    this.libraryUrl = libraryUrl;
    this.ref = ref;
    this.readers = readers;
  }

  async read(): Promise<LibrarySnapshot> {
    const checkout = await this.source.fetch(this.libraryUrl, this.ref);
    const { installable } = installableSkills(readCatalog(checkout.path).skills);
    const owners = installable.map((skill) => [skill.name, this.readers.ownersOf(checkout.path, skill.relativePath)] as const);
    return {
      libraryUrl: this.libraryUrl,
      commit: checkout.commit,
      skills: installable,
      settings: this.readers.readSettings(checkout.path),
      ownersByName: Object.fromEntries(owners),
    };
  }

  async skillMarkdown(skill: CatalogSkill): Promise<string> {
    return readFileSync(join(skill.absolutePath, 'SKILL.md'), 'utf8');
  }
}

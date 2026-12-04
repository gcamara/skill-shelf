import type { CatalogSkill } from '../../../src/contracts.ts';
import type { LibraryReader, LibrarySnapshot } from '../ports.ts';

/**
 * Holds the last fetched Library so views do not trigger a fetch each time.
 * Sync marks it stale, because Sync is what moves the checkout forward. A
 * stale snapshot is replaced on the next read; if that read fails (offline),
 * the old one keeps serving rather than blanking the app.
 *
 * @example const snapshot = await cache.get(); cache.invalidate()
 */
export class SnapshotCache {
  private readonly reader: LibraryReader;
  private snapshot: LibrarySnapshot | null = null;
  private stale = true;

  constructor(reader: LibraryReader) {
    this.reader = reader;
  }

  async get(): Promise<LibrarySnapshot> {
    if (this.snapshot !== null && !this.stale) return this.snapshot;
    try {
      const fresh = await this.reader.read();
      this.snapshot = fresh;
      this.stale = false;
      return fresh;
    } catch (error) {
      if (this.snapshot !== null) return this.snapshot;
      throw error;
    }
  }

  /** The cached snapshot, or null before the first successful read. */
  peek(): LibrarySnapshot | null {
    return this.snapshot;
  }

  invalidate(): void {
    this.stale = true;
  }

  skillMarkdown(skill: CatalogSkill): Promise<string> {
    return this.reader.skillMarkdown(skill);
  }
}

/**
 * @example const skill = findSkill(snapshot, 'tdd') // throws for an unknown name
 */
export function findSkill(snapshot: LibrarySnapshot, name: string): CatalogSkill {
  const skill = snapshot.skills.find((candidate) => candidate.name === name);
  if (skill !== undefined) return skill;
  const known = snapshot.skills.slice(0, 5).map((candidate) => candidate.name).join(', ');
  throw new Error(`No Skill named "${name}" in the Library at ${snapshot.commit}; expected one of its Skills (for example: ${known}).`);
}

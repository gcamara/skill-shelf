import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SavedLibraryFile, acceptedLibraryUrl, pickLibrary } from '../main/settings/library-choice.ts';
import { SetupDesk } from '../main/setup-desk.ts';
import type { SetupDeskDeps } from '../main/setup-desk.ts';

const SHIPPED = 'https://github.com/gcamara/skill-shelf.git';
const OTHER = 'https://github.com/ana/shelf.git';

/** Records what a SetupDesk asked of the machine, so a test can read it back. */
class FakeMachine {
  saved: string[] = [];
  restarts = 0;
  programs = new Set(['git']);

  deps(choice: SetupDeskDeps['choice']): SetupDeskDeps {
    return {
      choice,
      shippedLibraryUrl: SHIPPED,
      saveLibrary: (libraryUrl) => this.saved.push(libraryUrl),
      folderExists: (path) => path === 'C:/work/library',
      programRuns: (program) => this.programs.has(program),
      restart: () => (this.restarts += 1),
    };
  }
}

test('pickLibrary prefers the variable, then the saved choice, then the shipped Library', () => {
  assert.deepEqual(pickLibrary({ SKILL_SHELF_LIBRARY: 'C:/lib' }, OTHER, SHIPPED), { libraryUrl: 'C:/lib', lockedByEnvironment: true });
  assert.deepEqual(pickLibrary({}, OTHER, SHIPPED), { libraryUrl: OTHER, lockedByEnvironment: false });
  assert.deepEqual(pickLibrary({ SKILL_SHELF_LIBRARY: '' }, null, SHIPPED), { libraryUrl: SHIPPED, lockedByEnvironment: false });
});

test('acceptedLibraryUrl takes a GitHub URL or an existing folder and names anything else', () => {
  const exists = (path: string): boolean => path === 'C:/work/library';
  assert.equal(acceptedLibraryUrl(`  ${OTHER} `, exists), OTHER);
  assert.equal(acceptedLibraryUrl('C:/work/library', exists), 'C:/work/library');
  assert.throws(() => acceptedLibraryUrl('C:/nowhere', exists), /"C:\/nowhere" does not exist/);
  assert.throws(() => acceptedLibraryUrl('https://example.org/x', exists), /"https:\/\/example.org\/x" is not a GitHub repository/);
});

test('SavedLibraryFile reads back what it saved and treats a broken file as nothing chosen', () => {
  const folder = mkdtempSync(join(tmpdir(), 'shelf-setup-'));
  const file = new SavedLibraryFile(join(folder, 'nested', 'desktop-settings.json'));
  assert.equal(file.load(), null);
  file.save(OTHER);
  assert.equal(file.load(), OTHER);
  writeFileSync(join(folder, 'nested', 'desktop-settings.json'), 'not json');
  assert.equal(file.load(), null);
  rmSync(folder, { recursive: true, force: true });
});

test('setup reports the Library of this run and the programs the machine lacks', async () => {
  const machine = new FakeMachine();
  machine.programs.clear();
  const setup = await new SetupDesk(machine.deps({ libraryUrl: OTHER, lockedByEnvironment: false })).setup();
  assert.deepEqual(setup, { libraryUrl: OTHER, lockedByEnvironment: false, defaultLibraryUrl: SHIPPED, missingPrograms: ['git'] });
});

test('chooseLibrary saves an accepted Library and restarts; a refused one changes nothing', async () => {
  const machine = new FakeMachine();
  const desk = new SetupDesk(machine.deps({ libraryUrl: SHIPPED, lockedByEnvironment: false }));
  await desk.chooseLibrary(OTHER);
  assert.deepEqual([machine.saved, machine.restarts], [[OTHER], 1]);
  await assert.rejects(desk.chooseLibrary('ftp://nope'), /is not a GitHub repository/);
  await assert.rejects(desk.chooseLibrary(42 as unknown as string), /Library is number/);
  assert.deepEqual([machine.saved, machine.restarts], [[OTHER], 1]);
});

test('chooseLibrary refuses while the variable decides the Library', async () => {
  const machine = new FakeMachine();
  const desk = new SetupDesk(machine.deps({ libraryUrl: 'C:/lib', lockedByEnvironment: true }));
  await assert.rejects(desk.chooseLibrary(OTHER), /SKILL_SHELF_LIBRARY is set to "C:\/lib"/);
  assert.equal(machine.restarts, 0);
});

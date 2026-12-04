import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { addCommand } from '../src/commands/add-command.ts';
import type { CommandContext } from '../src/commands/command-context.ts';
import { listCommand } from '../src/commands/list-command.ts';
import { removeCommand } from '../src/commands/remove-command.ts';
import { statusCommand } from '../src/commands/status-command.ts';
import { syncCommand } from '../src/commands/sync-command.ts';
import { readInstallLock } from '../src/install/install-lock.ts';
import { LocalLibrarySource } from '../src/library/git-library-source.ts';
import { allTargets } from '../src/targets/detect-targets.ts';
import { FakeGitRunner } from './fakes/fake-git-runner.ts';

interface World {
  root: string;
  library: string;
  home: string;
  output: string[];
  context: CommandContext;
}

function writeSkill(library: string, tier: string, name: string, body: string): void {
  const folder = join(library, 'skills', tier, name);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'SKILL.md'), `---\nname: ${name}\ndescription: Does ${name} work.\n---\n${body}\n`);
}

function makeWorld(): World {
  const root = mkdtempSync(join(tmpdir(), 'shelf-'));
  const library = join(root, 'library');
  const home = join(root, 'home');
  writeSkill(library, 'always-on', 'basics', 'first version');
  writeSkill(library, 'core', 'extra', 'core body');
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(home, '.agents'), { recursive: true });
  const output: string[] = [];
  const context: CommandContext = {
    library: new LocalLibrarySource(new FakeGitRunner('c1')),
    libraryUrl: library,
    ref: 'main',
    targets: allTargets(home),
    scope: 'user',
    projectRoot: join(root, 'repo'),
    homeDirectory: home,
    now: () => new Date('2026-01-02T03:04:05.000Z'),
    print: (line) => output.push(line),
  };
  return { root, library, home, output, context };
}

const lockOf = (world: World) => readInstallLock(join(world.home, '.skill-shelf', 'lock.json'));
const claudeSkill = (world: World, name: string) => join(world.home, '.claude', 'skills', name);
const codexSkill = (world: World, name: string) => join(world.home, '.agents', 'skills', name);

describe('commands over temp directories', () => {
  let world: World;
  beforeEach(() => {
    world = makeWorld();
  });
  afterEach(() => rmSync(world.root, { recursive: true, force: true }));

  it('sync installs the Always-on Skill into both tools and writes the lockfile', async () => {
    assert.equal(await syncCommand(world.context, []), 0);
    assert.ok(existsSync(join(claudeSkill(world, 'basics'), 'SKILL.md')));
    assert.ok(existsSync(join(codexSkill(world, 'basics'), 'SKILL.md')));
    assert.equal(existsSync(claudeSkill(world, 'extra')), false);
    const entries = lockOf(world).installations;
    assert.deepEqual(entries.map((entry) => `${entry.name}:${entry.tool}:${entry.commit}`), ['basics:claude-code:c1', 'basics:codex:c1']);
  });

  it('sync --dry-run prints the plan and changes nothing', async () => {
    await syncCommand(world.context, ['--dry-run']);
    assert.equal(existsSync(claudeSkill(world, 'basics')), false);
    assert.equal(existsSync(join(world.home, '.skill-shelf', 'lock.json')), false);
    assert.ok(world.output.some((line) => line.includes('install basics')));
  });

  it('add installs a Core Skill into every detected tool', async () => {
    assert.equal(await addCommand(world.context, ['extra']), 0);
    assert.ok(existsSync(join(claudeSkill(world, 'extra'), 'SKILL.md')));
    assert.ok(existsSync(join(codexSkill(world, 'extra'), 'SKILL.md')));
    assert.equal(lockOf(world).installations.length, 2);
  });

  it('add refuses an unknown name and says how many skills exist', async () => {
    assert.equal(await addCommand(world.context, ['nope']), 1);
    assert.ok(world.output.some((line) => line.includes('"nope"') && line.includes('2 skills')));
  });

  it('add refuses a Foreign Skill, leaves it untouched and changes nothing', async () => {
    mkdirSync(codexSkill(world, 'extra'), { recursive: true });
    writeFileSync(join(codexSkill(world, 'extra'), 'SKILL.md'), 'mine');
    assert.equal(await addCommand(world.context, ['extra']), 1);
    assert.equal(readFileSync(join(codexSkill(world, 'extra'), 'SKILL.md'), 'utf8'), 'mine');
    assert.equal(existsSync(claudeSkill(world, 'extra')), false);
    assert.equal(existsSync(join(world.home, '.skill-shelf', 'lock.json')), false);
    assert.ok(world.output.some((line) => line.includes('not installed by skill-shelf')));
  });

  it('a Local Edit survives a Library change: sync skips it and reports it', async () => {
    await syncCommand(world.context, []);
    writeFileSync(join(claudeSkill(world, 'basics'), 'SKILL.md'), 'my edit');
    writeSkill(world.library, 'always-on', 'basics', 'second version');
    world.output.length = 0;
    await syncCommand(world.context, []);
    assert.equal(readFileSync(join(claudeSkill(world, 'basics'), 'SKILL.md'), 'utf8'), 'my edit');
    assert.ok(world.output.some((line) => line.includes('skip basics (claude-code)')));
    assert.match(readFileSync(join(codexSkill(world, 'basics'), 'SKILL.md'), 'utf8'), /second version/);
  });

  it('remove deletes only what the lockfile lists', async () => {
    await addCommand(world.context, ['extra']);
    mkdirSync(claudeSkill(world, 'unrelated'), { recursive: true });
    assert.equal(await removeCommand(world.context, ['extra']), 0);
    assert.equal(existsSync(claudeSkill(world, 'extra')), false);
    assert.equal(existsSync(codexSkill(world, 'extra')), false);
    assert.ok(existsSync(claudeSkill(world, 'unrelated')));
    assert.equal(lockOf(world).installations.length, 0);
  });

  it('remove of a name outside the lockfile deletes nothing and exits 1', async () => {
    mkdirSync(claudeSkill(world, 'extra'), { recursive: true });
    assert.equal(await removeCommand(world.context, ['extra']), 1);
    assert.ok(existsSync(claudeSkill(world, 'extra')));
  });

  it('list marks installed skills and status shows revisions without changing anything', async () => {
    await syncCommand(world.context, []);
    world.output.length = 0;
    await listCommand(world.context, []);
    assert.ok(world.output.some((line) => line.includes('[installed]') && line.includes('basics')));
    assert.ok(world.output.some((line) => !line.includes('[installed]') && line.includes('extra')));
    world.output.length = 0;
    assert.equal(await statusCommand(world.context, []), 0);
    assert.ok(world.output.some((line) => line.includes('basics (codex) always-on')));
    assert.ok(world.output.includes('Sync would change nothing.'));
  });
});

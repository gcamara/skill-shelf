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
import { runSync, syncCommand } from '../src/commands/sync-command.ts';
import { readInstallLock } from '../src/install/install-lock.ts';
import { LocalLibrarySource } from '../src/library/git-library-source.ts';
import { allTargets } from '../src/targets/detect-targets.ts';
import { FakeGitRunner } from './fakes/fake-git-runner.ts';
import { FakePluginHost } from './fakes/fake-plugin-host.ts';

interface World {
  root: string;
  library: string;
  home: string;
  output: string[];
  hosts: FakePluginHost[];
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
  const hosts = [new FakePluginHost('claude-code'), new FakePluginHost('codex')];
  const context: CommandContext = {
    library: new LocalLibrarySource(new FakeGitRunner('c1')),
    libraryUrl: library,
    ref: 'main',
    targets: allTargets(home),
    scope: 'user',
    projectRoot: join(root, 'repo'),
    homeDirectory: home,
    pluginHosts: hosts,
    now: () => new Date('2026-01-02T03:04:05.000Z'),
    print: (line) => output.push(line),
  };
  return { root, library, home, output, hosts, context };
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

  it('sync delivers the Always-on Skill through the Mandatory Set, not as a copy', async () => {
    assert.equal(await syncCommand(world.context, []), 0);
    assert.equal(existsSync(claudeSkill(world, 'basics')), false);
    assert.equal(existsSync(codexSkill(world, 'basics')), false);
    assert.equal(lockOf(world).installations.length, 0);
    assert.deepEqual(world.hosts.map((host) => host.installs.length), [1, 1]);
    assert.ok(existsSync(join(world.home, '.skill-shelf', 'mandatory', 'plugins', 'mandatory', 'skills', 'basics', 'SKILL.md')));
    assert.ok(world.output.includes('mandatory + basics (claude-code)'));
    assert.ok(world.output.includes('mandatory + basics (codex)'));
  });

  it('a second sync prints "~" for a changed Always-on Skill and nothing for an unchanged one', async () => {
    await syncCommand(world.context, []);
    world.output.length = 0;
    await syncCommand(world.context, []);
    assert.equal(world.output.some((line) => line.startsWith('mandatory ')), false);
    writeSkill(world.library, 'always-on', 'basics', 'second version');
    await syncCommand(world.context, []);
    assert.ok(world.output.includes('mandatory ~ basics (codex)'));
  });

  it('sync --dry-run prints what the Mandatory Set would hold and calls no Tool', async () => {
    await syncCommand(world.context, ['--dry-run']);
    assert.equal(existsSync(join(world.home, '.skill-shelf', 'lock.json')), false);
    assert.equal(existsSync(join(world.home, '.skill-shelf', 'mandatory')), false);
    assert.deepEqual(world.hosts.map((host) => host.installs.length), [0, 0]);
    assert.ok(world.output.includes('mandatory set would hold: basics'));
  });

  it('runSync hands back a typed report instead of printing the mandatory lines', async () => {
    const report = await runSync(world.context, { dryRun: false });
    assert.deepEqual(report.mandatory.map((result) => [result.tool, result.added]), [['claude-code', ['basics']], ['codex', ['basics']]]);
    assert.equal(report.commit, 'c1');
    assert.equal(world.output.some((line) => line.startsWith('mandatory ')), false);
  });

  it('sync in Project Scope never calls a Tool', async () => {
    const project = { ...world.context, scope: 'project' as const };
    await syncCommand(project, []);
    assert.deepEqual(world.hosts.map((host) => host.installs.length), [0, 0]);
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
    await addCommand(world.context, ['extra']);
    writeFileSync(join(claudeSkill(world, 'extra'), 'SKILL.md'), 'my edit');
    writeSkill(world.library, 'core', 'extra', 'second version');
    world.output.length = 0;
    await syncCommand(world.context, []);
    assert.equal(readFileSync(join(claudeSkill(world, 'extra'), 'SKILL.md'), 'utf8'), 'my edit');
    assert.ok(world.output.some((line) => line.includes('skip extra (claude-code)')));
    assert.match(readFileSync(join(codexSkill(world, 'extra'), 'SKILL.md'), 'utf8'), /second version/);
  });

  it('add refuses an Always-on Skill and says the Mandatory Set delivers it through sync', async () => {
    assert.equal(await addCommand(world.context, ['basics']), 1);
    assert.ok(world.output.some((line) => line.includes('Mandatory Set') && line.includes('skill-shelf sync')));
    assert.equal(existsSync(claudeSkill(world, 'basics')), false);
  });

  it('add refuses a revoked name and gives the reason', async () => {
    writeFileSync(join(world.library, 'shelf.yml'), 'revoked:\n  - name: extra\n    reason: prints tokens to the log\n');
    assert.equal(await addCommand(world.context, ['extra']), 1);
    assert.ok(world.output.some((line) => line.includes('"extra"') && line.includes('prints tokens to the log')));
    assert.equal(existsSync(claudeSkill(world, 'extra')), false);
  });

  it('a Revocation removes the copies and their lockfile entries; the Foreign Skill of that name stays', async () => {
    await addCommand(world.context, ['extra']);
    writeFileSync(join(world.library, 'shelf.yml'), 'revoked:\n  - name: extra\n    reason: leaks\n');
    await syncCommand(world.context, []);
    assert.equal(existsSync(claudeSkill(world, 'extra')), false);
    assert.equal(existsSync(codexSkill(world, 'extra')), false);
    assert.equal(lockOf(world).installations.length, 0);
    assert.ok(world.output.some((line) => line.includes('remove extra (codex): revoked')));
    mkdirSync(claudeSkill(world, 'extra'), { recursive: true });
    await syncCommand(world.context, []);
    assert.ok(existsSync(claudeSkill(world, 'extra')));
  });

  it('a Revocation of a Local Edit keeps the edited copy under backup/ and says where', async () => {
    await addCommand(world.context, ['extra']);
    writeFileSync(join(claudeSkill(world, 'extra'), 'SKILL.md'), 'my edit');
    writeFileSync(join(world.library, 'shelf.yml'), 'revoked:\n  - name: extra\n    reason: leaks\n');
    const report = await runSync(world.context, { dryRun: false });
    const kept = join(world.home, '.skill-shelf', 'backup', 'extra-20260102T030405Z');
    assert.deepEqual(report.backups, [{ name: 'extra', tool: 'claude-code', path: kept }]);
    assert.equal(readFileSync(join(kept, 'SKILL.md'), 'utf8'), 'my edit');
    assert.equal(existsSync(claudeSkill(world, 'extra')), false);
  });

  it('a Revocation drops the Skill from the Mandatory Set', async () => {
    await syncCommand(world.context, []);
    writeFileSync(join(world.library, 'shelf.yml'), 'revoked:\n  - name: basics\n    reason: leaks\n');
    world.output.length = 0;
    await syncCommand(world.context, []);
    assert.ok(world.output.includes('mandatory - basics (codex)'));
    assert.deepEqual(world.hosts.map((host) => host.uninstalls), [1, 1]);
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

  it('list marks installed skills and mandatory ones; status shows revisions and the Mandatory Set', async () => {
    await addCommand(world.context, ['extra']);
    await syncCommand(world.context, []);
    world.output.length = 0;
    await listCommand(world.context, []);
    assert.ok(world.output.some((line) => line.includes('[mandatory]') && line.includes('basics')));
    assert.ok(world.output.some((line) => line.includes('[installed]') && line.includes('extra')));
    world.output.length = 0;
    assert.equal(await statusCommand(world.context, []), 0);
    assert.ok(world.output.some((line) => line.includes('extra (codex) core')));
    assert.ok(world.output.includes('  codex: basics'));
    assert.ok(world.output.includes('Sync would change nothing.'));
  });
});

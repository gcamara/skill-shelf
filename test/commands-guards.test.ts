import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { addCommand } from '../src/commands/add-command.ts';
import type { CommandContext } from '../src/commands/command-context.ts';
import { syncCommand } from '../src/commands/sync-command.ts';
import { readInstallLock } from '../src/install/install-lock.ts';
import { LocalLibrarySource } from '../src/library/git-library-source.ts';
import { allTargets } from '../src/targets/detect-targets.ts';
import { FakeGitRunner } from './fakes/fake-git-runner.ts';

interface Sandbox {
  root: string;
  home: string;
  repo: string;
  output: string[];
  context: CommandContext;
}

function writeSkill(root: string, folder: string, name: string): void {
  const target = join(root, 'library', 'skills', folder);
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'SKILL.md'), `---\nname: ${name}\ndescription: d\n---\nbody\n`);
}

function makeSandbox(scope: 'user' | 'project'): Sandbox {
  const root = mkdtempSync(join(tmpdir(), 'shelf-'));
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  for (const folder of [join(home, '.claude'), join(home, '.agents'), repo]) mkdirSync(folder, { recursive: true });
  const output: string[] = [];
  const context: CommandContext = {
    library: new LocalLibrarySource(new FakeGitRunner('c1')),
    libraryUrl: join(root, 'library'),
    ref: 'main',
    targets: allTargets(home),
    scope,
    projectRoot: repo,
    homeDirectory: home,
    pluginHosts: [],
    now: () => new Date('2026-01-02T03:04:05.000Z'),
    print: (line) => output.push(line),
  };
  return { root, home, repo, output, context };
}

describe('a Library the Check would reject', () => {
  let sandbox: Sandbox;
  beforeEach(() => {
    sandbox = makeSandbox('user');
    writeSkill(sandbox.root, 'always-on/escape', '../../escape');
    writeSkill(sandbox.root, 'always-on/differs', 'other-name');
    writeSkill(sandbox.root, 'always-on/twin', 'twin');
    writeSkill(sandbox.root, 'core/twin', 'twin');
  });
  afterEach(() => rmSync(sandbox.root, { recursive: true, force: true }));

  // Regression: sync once created <home>/escape from a Skill named "../../escape".
  it('sync installs none of them and writes nothing outside the skills directories', async () => {
    assert.equal(await syncCommand(sandbox.context, []), 0);
    assert.equal(existsSync(join(sandbox.home, 'escape')), false);
    assert.equal(existsSync(join(sandbox.home, '.claude', 'skills')), false);
    assert.equal(sandbox.output.filter((line) => line.startsWith('ignored ')).length, 4);
  });

  it('add refuses each of them by name', async () => {
    for (const name of ['../../escape', 'other-name', 'twin']) {
      assert.equal(await addCommand(sandbox.context, [name]), 1, name);
    }
    assert.equal(existsSync(join(sandbox.home, 'escape')), false);
    assert.equal(existsSync(join(sandbox.home, '.skill-shelf', 'lock.json')), false);
  });
});

describe('Project Scope', () => {
  let sandbox: Sandbox;
  beforeEach(() => {
    sandbox = makeSandbox('project');
    writeSkill(sandbox.root, 'always-on/basics', 'basics');
    writeSkill(sandbox.root, 'core/extra', 'extra');
  });
  afterEach(() => rmSync(sandbox.root, { recursive: true, force: true }));

  it('add installs into the repository, records it there and says what to ignore', async () => {
    assert.equal(await addCommand(sandbox.context, ['extra']), 0);
    assert.ok(existsSync(join(sandbox.repo, '.claude', 'skills', 'extra', 'SKILL.md')));
    assert.ok(existsSync(join(sandbox.repo, '.agents', 'skills', 'extra', 'SKILL.md')));
    assert.equal(readInstallLock(join(sandbox.repo, '.skill-shelf.lock.json')).installations.length, 2);
    assert.ok(sandbox.output.some((line) => line.includes('.gitignore: .claude/skills/extra/, .agents/skills/extra/')));
    assert.equal(existsSync(join(sandbox.home, '.claude', 'skills')), false);
  });

  it('sync does not bring Always-on Skills into a repository', async () => {
    await addCommand(sandbox.context, ['extra']);
    assert.equal(await syncCommand(sandbox.context, []), 0);
    assert.equal(existsSync(join(sandbox.repo, '.claude', 'skills', 'basics')), false);
  });

  it('sync restores a project Skill whose folder was deleted', async () => {
    await addCommand(sandbox.context, ['extra']);
    rmSync(join(sandbox.repo, '.claude', 'skills', 'extra'), { recursive: true });
    await syncCommand(sandbox.context, []);
    assert.ok(existsSync(join(sandbox.repo, '.claude', 'skills', 'extra', 'SKILL.md')));
  });
});

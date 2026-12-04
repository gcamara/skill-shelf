import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { CatalogSkill } from '../src/contracts.ts';
import { ProcessGitRunner } from '../src/library/git-runner.ts';
import { syncMandatorySet } from '../src/mandatory/mandatory-set.ts';
import type { MandatorySyncRequest } from '../src/mandatory/mandatory-set.ts';
import { readMandatoryState } from '../src/mandatory/mandatory-state.ts';
import { FakePluginHost } from './fakes/fake-plugin-host.ts';
import { catalogSkillFixture } from './fakes/fake-agent-target.ts';

let root = '';
let shelfHome = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shelf-'));
  shelfHome = join(root, 'shelf');
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

function alwaysOn(name: string, body: string): CatalogSkill {
  const folder = join(root, 'library', name);
  mkdirSync(join(folder, 'refs'), { recursive: true });
  writeFileSync(join(folder, 'SKILL.md'), `---\nname: ${name}\n---\n${body}\r\nline two\n`);
  writeFileSync(join(folder, 'refs', 'a.md'), body);
  return catalogSkillFixture({ name, tier: 'always-on', absolutePath: folder, revision: `rev-${name}-${body}` });
}

function request(skills: CatalogSkill[], hosts: FakePluginHost[], overrides: Partial<MandatorySyncRequest> = {}): MandatorySyncRequest {
  return { skills, revokedNames: [], commit: 'c0ffee1234567890abcdef', shelfHome, hosts, git: new ProcessGitRunner(), ...overrides };
}

const marketplace = (): string => join(shelfHome, 'mandatory');
const buildCount = (): number => Number(new ProcessGitRunner().run(['rev-list', '--count', 'HEAD'], marketplace()));

describe('the marketplace', () => {
  it('holds the manifests, a version only in the Codex manifest, and each Skill byte for byte', async () => {
    const alpha = alwaysOn('alpha', 'one');
    await syncMandatorySet(request([alpha], [new FakePluginHost('codex')]));
    const market = JSON.parse(readFileSync(join(marketplace(), '.claude-plugin', 'marketplace.json'), 'utf8'));
    assert.deepEqual([market.name, market.owner, market.plugins[0].name, market.plugins[0].source], ['skill-shelf', { name: 'skill-shelf' }, 'mandatory', './plugins/mandatory']);
    const pluginRoot = join(marketplace(), 'plugins', 'mandatory');
    const nested = JSON.parse(readFileSync(join(pluginRoot, '.claude-plugin', 'plugin.json'), 'utf8'));
    assert.equal('version' in nested, false);
    assert.equal(JSON.parse(readFileSync(join(pluginRoot, 'plugin.json'), 'utf8')).version, 'c0ffee123456');
    const copied = readFileSync(join(pluginRoot, 'skills', 'alpha', 'SKILL.md'));
    assert.deepEqual(copied, readFileSync(join(alpha.absolutePath, 'SKILL.md')));
  });

  it('leaves out Skills that are not Always-on or are revoked', async () => {
    const skills = [alwaysOn('alpha', 'one'), alwaysOn('leaky', 'x'), catalogSkillFixture({ name: 'core-one', tier: 'core' })];
    await syncMandatorySet(request(skills, [new FakePluginHost('codex')], { revokedNames: ['leaky'] }));
    assert.deepEqual(readdirSync(join(marketplace(), 'plugins', 'mandatory', 'skills')), ['alpha']);
  });

  it('makes one git revision per change and none when nothing changed', async () => {
    const hosts = [new FakePluginHost('codex')];
    await syncMandatorySet(request([alwaysOn('alpha', 'one')], hosts));
    await syncMandatorySet(request([alwaysOn('alpha', 'one')], hosts));
    assert.equal(buildCount(), 1);
    await syncMandatorySet(request([alwaysOn('alpha', 'two')], hosts, { commit: 'deadbeef0000111122' }));
    assert.equal(buildCount(), 2);
  });

  it('drops a Skill that left the set from the folder', async () => {
    const hosts = [new FakePluginHost('codex')];
    await syncMandatorySet(request([alwaysOn('alpha', 'one'), alwaysOn('beta', 'one')], hosts));
    await syncMandatorySet(request([alwaysOn('alpha', 'one')], hosts));
    assert.equal(existsSync(join(marketplace(), 'plugins', 'mandatory', 'skills', 'beta')), false);
  });
});

describe('what each Tool is told', () => {
  it('reports added, then updated and removed on the next run, per Tool', async () => {
    const claude = new FakePluginHost('claude-code');
    const codex = new FakePluginHost('codex');
    const first = await syncMandatorySet(request([alwaysOn('alpha', 'one'), alwaysOn('beta', 'one')], [claude, codex]));
    assert.deepEqual(first.map((r) => [r.tool, r.added, r.removed, r.updated]), [['claude-code', ['alpha', 'beta'], [], []], ['codex', ['alpha', 'beta'], [], []]]);
    const second = await syncMandatorySet(request([alwaysOn('alpha', 'two')], [claude, codex], { commit: 'deadbeef0000111122' }));
    assert.deepEqual([second[0]?.added, second[0]?.removed, second[0]?.updated, second[0]?.current], [[], ['beta'], ['alpha'], ['alpha']]);
    assert.equal(claude.installs.length, 2);
  });

  it('skips a Tool that is not available without a result row', async () => {
    const missing = new FakePluginHost('claude-code', { available: false });
    const results = await syncMandatorySet(request([alwaysOn('alpha', 'one')], [missing, new FakePluginHost('codex')]));
    assert.deepEqual(results.map((r) => r.tool), ['codex']);
    assert.equal(missing.installs.length, 0);
    assert.deepEqual(Object.keys(readMandatoryState(shelfHome)), ['codex']);
  });

  it('records nothing for a Tool whose install failed, and the error reaches the caller', async () => {
    const broken = new FakePluginHost('claude-code', { failure: 'claude-code: "claude plugin install" exited with code 1: boom' });
    await assert.rejects(syncMandatorySet(request([alwaysOn('alpha', 'one')], [broken])), /boom/);
    assert.deepEqual(readMandatoryState(shelfHome), {});
  });

  it('keeps the record of a Tool that succeeded before another failed', async () => {
    const hosts = [new FakePluginHost('claude-code'), new FakePluginHost('codex', { failure: 'codex down' })];
    await assert.rejects(syncMandatorySet(request([alwaysOn('alpha', 'one')], hosts)), /codex down/);
    assert.deepEqual(Object.keys(readMandatoryState(shelfHome)), ['claude-code']);
  });

  it('uninstalls instead of installing an empty set, and forgets the Tool', async () => {
    const codex = new FakePluginHost('codex');
    await syncMandatorySet(request([alwaysOn('alpha', 'one')], [codex]));
    const results = await syncMandatorySet(request([alwaysOn('alpha', 'one')], [codex], { revokedNames: ['alpha'] }));
    assert.equal(codex.uninstalls, 1);
    assert.equal(codex.installs.length, 1);
    assert.deepEqual(results.map((r) => [r.removed, r.current]), [[['alpha'], []]]);
    assert.deepEqual(readMandatoryState(shelfHome), {});
  });

  it('an empty set on a Tool that never had the plugin does nothing', async () => {
    const codex = new FakePluginHost('codex');
    assert.deepEqual(await syncMandatorySet(request([], [codex])), []);
    assert.equal(codex.uninstalls, 0);
  });
});

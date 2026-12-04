import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ClaudeCodePluginHost } from '../src/mandatory/claude-code-plugin-host.ts';
import { CodexPluginHost } from '../src/mandatory/codex-plugin-host.ts';
import { invocationFor } from '../src/mandatory/process-runner.ts';
import { FakeProcessRunner } from './fakes/fake-process-runner.ts';

const ROOT = '/home/ana/.skill-shelf/mandatory';

describe('Claude Code host', () => {
  it('first time: registers the marketplace, refreshes it and installs', async () => {
    const runner = new FakeProcessRunner([{ when: 'plugin list', exitCode: 0, stdout: '[]' }]);
    await new ClaudeCodePluginHost(runner).install(ROOT);
    assert.deepEqual(runner.lines, [
      `claude plugin marketplace add ${ROOT}`,
      'claude plugin marketplace update skill-shelf',
      'claude plugin list --json',
      'claude plugin install mandatory@skill-shelf',
    ]);
  });

  it('later: tolerates "already added" and updates instead of installing', async () => {
    const runner = new FakeProcessRunner([
      { when: 'marketplace add', exitCode: 1, stderr: 'Marketplace already added' },
      { when: 'plugin list', exitCode: 0, stdout: '[{"id":"mandatory@skill-shelf"}]' },
    ]);
    await new ClaudeCodePluginHost(runner).install(ROOT);
    assert.equal(runner.lines.at(-1), 'claude plugin update mandatory@skill-shelf');
    assert.equal(runner.lines.some((line) => line.includes('plugin install')), false);
  });

  it('a failing install names the tool, the command and stderr', async () => {
    const runner = new FakeProcessRunner([{ when: 'plugin install', exitCode: 2, stderr: 'plugin is broken' }]);
    await assert.rejects(new ClaudeCodePluginHost(runner).install(ROOT), /claude-code: "claude plugin install mandatory@skill-shelf" exited with code 2: plugin is broken/);
  });

  it('uninstall removes the plugin, then the marketplace', async () => {
    const runner = new FakeProcessRunner();
    await new ClaudeCodePluginHost(runner).uninstall();
    assert.deepEqual(runner.lines, ['claude plugin uninstall mandatory@skill-shelf', 'claude plugin marketplace remove skill-shelf']);
  });

  it('is available when --version exits 0 and not otherwise', async () => {
    assert.equal(await new ClaudeCodePluginHost(new FakeProcessRunner()).isAvailable(), true);
    assert.equal(await new ClaudeCodePluginHost(new FakeProcessRunner([{ when: '--version', exitCode: 127 }])).isAvailable(), false);
  });
});

describe('Codex host', () => {
  it('adds the marketplace and the plugin, every time', async () => {
    const runner = new FakeProcessRunner([{ when: 'marketplace add', exitCode: 1, stderr: 'marketplace skill-shelf is already added' }]);
    const host = new CodexPluginHost(runner);
    await host.install(ROOT);
    await host.install(ROOT);
    assert.deepEqual(runner.lines, [
      `codex plugin marketplace add ${ROOT}`, 'codex plugin add mandatory@skill-shelf',
      `codex plugin marketplace add ${ROOT}`, 'codex plugin add mandatory@skill-shelf',
    ]);
  });

  it('a failing add names the tool, the command and stderr', async () => {
    const runner = new FakeProcessRunner([{ when: 'plugin add', exitCode: 1, stderr: 'bad manifest' }]);
    await assert.rejects(new CodexPluginHost(runner).install(ROOT), /codex: "codex plugin add mandatory@skill-shelf" exited with code 1: bad manifest/);
  });

  it('uninstall removes the plugin, then the marketplace', async () => {
    const runner = new FakeProcessRunner();
    await new CodexPluginHost(runner).uninstall();
    assert.deepEqual(runner.lines, ['codex plugin remove mandatory@skill-shelf', 'codex plugin marketplace remove skill-shelf']);
  });
});

describe('starting a program', () => {
  it('outside Windows the command is passed through untouched', () => {
    assert.deepEqual(invocationFor('claude', ['--version'], 'linux', '/usr/bin'), { file: 'claude', args: ['--version'], verbatim: false });
  });

  it('on Windows with nothing on PATH the name is kept so the start fails with the system message', () => {
    assert.deepEqual(invocationFor('claude', ['--version'], 'win32', ''), { file: 'claude', args: ['--version'], verbatim: false });
  });
});

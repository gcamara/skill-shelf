import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { allTargets, selectTargets } from '../src/targets/detect-targets.ts';

describe('targets', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'shelf-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it('maps each Tool to its skills directory per Scope', () => {
    const [claude, codex] = allTargets(home);
    assert.equal(claude?.skillsDirectory('user', '/repo'), join(home, '.claude', 'skills'));
    assert.equal(claude?.skillsDirectory('project', '/repo'), join('/repo', '.claude', 'skills'));
    assert.equal(codex?.skillsDirectory('user', '/repo'), join(home, '.agents', 'skills'));
    assert.equal(codex?.skillsDirectory('project', '/repo'), join('/repo', '.agents', 'skills'));
  });

  it('detects Claude Code by ~/.claude and Codex by ~/.codex', () => {
    mkdirSync(join(home, '.claude'));
    mkdirSync(join(home, '.codex'));
    assert.deepEqual(selectTargets(allTargets(home), undefined).map((target) => target.tool), ['claude-code', 'codex']);
  });

  it('returns only detected targets when no option is given', () => {
    mkdirSync(join(home, '.agents'));
    assert.deepEqual(selectTargets(allTargets(home), undefined).map((target) => target.tool), ['codex']);
  });

  it('honours --tool even when that Tool is not detected', () => {
    assert.deepEqual(selectTargets(allTargets(home), 'claude-code').map((target) => target.tool), ['claude-code']);
  });

  it('throws listing valid ids for an unknown tool', () => {
    assert.throws(() => selectTargets(allTargets(home), 'vim'), /"vim".*claude-code, codex/);
  });

  it('throws when nothing is detected and no tool is named', () => {
    assert.throws(() => selectTargets(allTargets(home), undefined), /claude-code, codex/);
  });
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planChange } from '../main/github/change-plan.ts';
import type { RepositoryFiles } from '../main/github/change-plan.ts';
import { moveCodeownersLine, removeCodeownersLine } from '../main/github/codeowners-edit.ts';
import { addRevocation } from '../main/github/shelf-yml-edit.ts';
import { skillFixture } from './fakes/fake-library.ts';

const NOW = new Date('2026-03-01T10:20:30.000Z');
const CODEOWNERS = '# owners\n/skills/core/ @maint\n/skills/core/tdd/ @ana\n/skills/core/other/ @bo\n';

function files(): RepositoryFiles {
  const blob = (path: string, sha: string) => ({ path, mode: '100644', type: 'blob', sha });
  return {
    entries: [blob('skills/core/tdd/SKILL.md', 's1'), blob('skills/core/tdd/refs/a.md', 's2'), blob('skills/core/other/SKILL.md', 's3'), { path: 'skills/core/tdd', mode: '040000', type: 'tree', sha: 't1' }],
    codeowners: CODEOWNERS,
    shelfYml: null,
  };
}

test('edit replaces SKILL.md with the new text on a named branch', () => {
  const plan = planChange({ kind: 'edit', name: 'tdd', skillMarkdown: 'new' }, skillFixture(), files(), NOW);
  assert.deepEqual(plan.tree, [{ path: 'skills/core/tdd/SKILL.md', mode: '100644', content: 'new' }]);
  assert.equal(plan.branch, 'skill-shelf/edit-tdd-20260301102030');
  assert.equal(plan.title, 'Edit tdd');
});

test('promote moves every file one Tier up and moves the CODEOWNERS line', () => {
  const plan = planChange({ kind: 'promote', name: 'tdd' }, skillFixture(), files(), NOW);
  assert.deepEqual(plan.tree.filter((entry) => 'sha' in entry && entry.sha !== null).map((entry) => entry.path), ['skills/always-on/tdd/SKILL.md', 'skills/always-on/tdd/refs/a.md']);
  assert.deepEqual(plan.tree.filter((entry) => 'sha' in entry && entry.sha === null).map((entry) => entry.path), ['skills/core/tdd/SKILL.md', 'skills/core/tdd/refs/a.md']);
  const owners = plan.tree.find((entry) => entry.path === '.github/CODEOWNERS');
  assert.ok(owners && 'content' in owners);
  assert.match(owners.content, /^\/skills\/always-on\/tdd\/ @ana$/m);
  assert.doesNotMatch(owners.content, /core\/tdd/);
});

test('a domain Skill promotes to core, and demote needs an Area to reach domain', () => {
  const domain = skillFixture({ name: 'tdd', tier: 'domain', area: 'web', relativePath: 'skills/domain/web/tdd' });
  const input = files();
  input.entries = [{ path: 'skills/domain/web/tdd/SKILL.md', mode: '100644', type: 'blob', sha: 'x' }];
  assert.equal(planChange({ kind: 'promote', name: 'tdd' }, domain, input, NOW).tree[0]?.path, 'skills/core/tdd/SKILL.md');
  assert.equal(planChange({ kind: 'demote', name: 'tdd', area: 'web' }, skillFixture(), files(), NOW).tree[0]?.path, 'skills/domain/web/tdd/SKILL.md');
  assert.throws(() => planChange({ kind: 'demote', name: 'tdd', area: null }, skillFixture(), files(), NOW), /without an Area/);
});

test('retire deletes the folder and its CODEOWNERS line', () => {
  const plan = planChange({ kind: 'retire', name: 'tdd' }, skillFixture(), files(), NOW);
  assert.equal(plan.tree.filter((entry) => 'sha' in entry && entry.sha === null).length, 2);
  const owners = plan.tree.find((entry) => entry.path === '.github/CODEOWNERS');
  assert.ok(owners && 'content' in owners);
  assert.equal(owners.content, '# owners\n/skills/core/ @maint\n/skills/core/other/ @bo\n');
});

test('revoke writes shelf.yml, creating it when absent', () => {
  const plan = planChange({ kind: 'revoke', name: 'tdd', reason: 'leaks' }, skillFixture(), files(), NOW);
  const shelf = plan.tree[0];
  assert.ok(shelf && 'content' in shelf);
  assert.match(shelf.content, /revoked:\n\s+- name: tdd\n\s+reason: leaks/);
  assert.match(plan.body, /Reason: leaks/);
});

test('a folder with no files in the tree is an error naming the folder', () => {
  const empty = files();
  empty.entries = [];
  assert.throws(() => planChange({ kind: 'retire', name: 'tdd' }, skillFixture(), empty, NOW), /No files found under "skills\/core\/tdd"/);
});

test('codeowners helpers leave unrelated and tier-wide lines alone', () => {
  assert.equal(moveCodeownersLine(CODEOWNERS, 'skills/core/tdd', 'skills/always-on/tdd').includes('/skills/core/ @maint'), true);
  assert.equal(moveCodeownersLine('/skills/core/tdd @ana\n', 'skills/core/tdd', 'skills/always-on/tdd'), '/skills/always-on/tdd @ana\n');
  assert.equal(removeCodeownersLine('# c\n', 'skills/core/tdd'), '# c\n');
});

test('addRevocation keeps comments and other keys, and refuses a duplicate or a non-list', () => {
  const existing = '# the library\nrelayUrl: https://relay.test\nrevoked:\n  - name: old\n    reason: bad\n';
  const updated = addRevocation(existing, { name: 'new', reason: 'worse' });
  assert.match(updated, /# the library/);
  assert.match(updated, /relayUrl: https:\/\/relay.test/);
  assert.match(updated, /name: new/);
  assert.throws(() => addRevocation(updated, { name: 'new', reason: 'x' }), /"new" is already revoked/);
  assert.throws(() => addRevocation('revoked: nope\n', { name: 'a', reason: 'b' }), /must be a list/);
  assert.match(addRevocation('relayUrl: https://r.test\n', { name: 'a', reason: 'b' }), /revoked:/);
});

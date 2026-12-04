import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSkillFrontMatter } from '../src/library/skill-front-matter.ts';

test('reads name, description and line count', () => {
  const result = readSkillFrontMatter('---\nname: fix-bug\ndescription: Fixes bugs\n---\nBody\n');
  assert.deepEqual(result, { name: 'fix-bug', description: 'Fixes bugs', lineCount: 5, problems: [] });
});

test('tolerates CRLF', () => {
  const result = readSkillFrontMatter('---\r\nname: a\r\ndescription: b\r\n---\r\nBody\r\n');
  assert.equal(result.name, 'a');
  assert.deepEqual(result.problems, []);
});

test('reports a missing opening fence', () => {
  const result = readSkillFrontMatter('# Title\nname: a\n');
  assert.equal(result.name, null);
  assert.match(result.problems[0] ?? '', /first line must be "---".*"# Title"/);
});

test('reports an unterminated block', () => {
  const result = readSkillFrontMatter('---\nname: a\ndescription: b\n');
  assert.match(result.problems[0] ?? '', /not closed/);
});

test('reports invalid YAML', () => {
  const result = readSkillFrontMatter('---\nname: [unclosed\n---\n');
  assert.match(result.problems[0] ?? '', /invalid YAML/);
});

test('reports a block that is not a mapping', () => {
  assert.match(readSkillFrontMatter('---\n- a\n- b\n---\n').problems[0] ?? '', /must be a mapping.*a list/);
  assert.match(readSkillFrontMatter('---\n---\n').problems[0] ?? '', /must be a mapping.*nothing/);
});

test('empty or non-string fields read as null without a problem', () => {
  const result = readSkillFrontMatter('---\nname: ""\ndescription: 5\n---\n');
  assert.deepEqual([result.name, result.description, result.problems], [null, null, []]);
});

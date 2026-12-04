import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CheckFailedError, checkSkillMarkdown } from '../main/github/skill-check.ts';
import { skillFixture } from './fakes/fake-library.ts';

const skill = skillFixture();
const good = '---\nname: tdd\ndescription: Test first.\n---\nBody\n';

function rules(text: string): string[] {
  return checkSkillMarkdown(skill, text).map((violation) => violation.rule);
}

test('valid text passes', () => {
  assert.deepEqual(rules(good), []);
});

test('broken front matter is reported once with the reason', () => {
  assert.deepEqual(rules('no front matter'), ['front-matter']);
});

test('missing description is reported', () => {
  assert.deepEqual(rules('---\nname: tdd\n---\nBody'), ['name-description-required']);
});

test('renaming the Skill breaks name-matches-folder', () => {
  assert.deepEqual(rules('---\nname: other\ndescription: d\n---\n'), ['name-matches-folder']);
});

test('a bad name format, a long description, a long file and a secret are all reported', () => {
  const body = `${'line\n'.repeat(600)}key AKIA${'A'.repeat(16)}\n`;
  const text = `---\nname: Bad_Name\ndescription: ${'d'.repeat(1100)}\n---\n${body}`;
  assert.deepEqual(rules(text).sort(), ['description-length', 'name-format', 'name-matches-folder', 'no-secrets', 'skill-md-length']);
});

test('CheckFailedError carries the violations and lists them in the message', () => {
  const violations = checkSkillMarkdown(skill, 'oops');
  const error = new CheckFailedError(violations);
  assert.equal(error.violations.length, 1);
  assert.match(error.message, /1 violation\(s\): front-matter/);
});

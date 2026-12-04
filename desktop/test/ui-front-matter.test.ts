import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitFrontMatter } from '../ui/src/app/markdown/front-matter.ts';

test('front matter is split from the body, in file order', () => {
  const parts = splitFrontMatter('---\nname: tdd\ndescription: "Test first."\n---\n# TDD\n');
  assert.deepEqual(parts.fields, [{ key: 'name', value: 'tdd' }, { key: 'description', value: 'Test first.' }]);
  assert.equal(parts.body, '# TDD\n');
});

test('a folded description is joined into one value; CRLF files split the same', () => {
  const parts = splitFrontMatter('---\r\nname: tdd\r\ndescription: >\r\n  Test first,\r\n  then code.\r\n---\r\nBody');
  assert.deepEqual(parts.fields[1], { key: 'description', value: 'Test first, then code.' });
  assert.equal(parts.body, 'Body');
});

test('a document without front matter, or with a rule further down, is all body', () => {
  assert.deepEqual(splitFrontMatter('# Title\n\n---\n\ntext'), { fields: [], body: '# Title\n\n---\n\ntext' });
});

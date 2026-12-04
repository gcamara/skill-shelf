import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { namesFolder, ownersOf, readCodeownersLines } from '../src/library/item-owners.ts';

let root = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'shelf-owners-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function writeCodeowners(text: string): void {
  mkdirSync(join(root, '.github'), { recursive: true });
  writeFileSync(join(root, '.github', 'CODEOWNERS'), text);
}

test('a missing CODEOWNERS file gives no lines and no Owners', () => {
  assert.deepEqual(readCodeownersLines(root), []);
  assert.deepEqual(ownersOf(root, 'skills/core/x'), []);
});

test('lines skip comments and blanks and keep every handle', () => {
  writeCodeowners('# note\n\n/skills/core/ @a\r\n/skills/core/x/ @ana @org/team  # trailing\n');
  assert.deepEqual(readCodeownersLines(root), [
    { pattern: '/skills/core/', owners: ['@a'] },
    { pattern: '/skills/core/x/', owners: ['@ana', '@org/team'] },
  ]);
});

test('ownersOf accepts the folder with or without slashes', () => {
  for (const pattern of ['/skills/core/x/', 'skills/core/x', '/skills/core/x', 'skills/core/x/']) {
    writeCodeowners(`${pattern} @ana\n`);
    assert.deepEqual(ownersOf(root, 'skills/core/x'), ['@ana'], pattern);
  }
});

test('ownersOf takes the last matching line', () => {
  writeCodeowners('/skills/core/x/ @first\n/skills/core/y/ @other\n/skills/core/x/ @second @third\n');
  assert.deepEqual(ownersOf(root, 'skills/core/x'), ['@second', '@third']);
});

test('Tier-wide, Area-wide and wildcard lines are not Owners', () => {
  writeCodeowners('* @a\n/skills/ @a\n/skills/core/ @a\n/skills/core/* @a\n/skills/core/xy/ @a\n');
  assert.deepEqual(ownersOf(root, 'skills/core/x'), []);
});

test('a line with no handle gives no Owners', () => {
  writeCodeowners('/skills/core/x/\n');
  assert.deepEqual(ownersOf(root, 'skills/core/x'), []);
});

test('namesFolder compares the whole path, not a prefix', () => {
  assert.equal(namesFolder('/skills/core/x/', 'skills/core/x'), true);
  assert.equal(namesFolder('/skills/core/', 'skills/core/x'), false);
});

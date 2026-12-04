import assert from 'node:assert/strict';
import { test } from 'node:test';
import { otherTheme, startingTheme } from '../ui/src/app/theme/theme-choice.ts';

test('a saved pick wins over the system; anything else falls back to the system', () => {
  assert.equal(startingTheme('light', true), 'light');
  assert.equal(startingTheme('dark', false), 'dark');
  assert.equal(startingTheme(null, true), 'dark');
  assert.equal(startingTheme('sepia', false), 'light');
});

test('otherTheme flips between the two', () => {
  assert.deepEqual([otherTheme('dark'), otherTheme('light')], ['light', 'dark']);
});

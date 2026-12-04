import assert from 'node:assert/strict';
import { test } from 'node:test';
import { widenPathOfThisProcess, widenedPath } from '../main/machine-path.ts';

test('widenedPath keeps the order, adds the login shell and the usual folders, and drops repeats', () => {
  const path = widenedPath('/usr/bin:/bin', '/opt/homebrew/bin:/usr/bin:/Users/ana/.nvm/bin', '/Users/ana', ':').split(':');
  assert.deepEqual(path.slice(0, 4), ['/usr/bin', '/bin', '/opt/homebrew/bin', '/Users/ana/.nvm/bin']);
  assert.equal(path.includes('/usr/local/bin'), true);
  assert.equal(new Set(path).size, path.length);
});

test('widenedPath copes with an empty PATH and a silent shell', () => {
  assert.equal(widenedPath('', '', '/home/bo', ':').startsWith('/opt/homebrew/bin:/usr/local/bin'), true);
});

test('widenPathOfThisProcess leaves Windows alone', () => {
  const env = { PATH: 'C:\Windows' };
  widenPathOfThisProcess(env, 'win32', 'C:/Users/ana');
  assert.equal(env.PATH, 'C:\Windows');
});

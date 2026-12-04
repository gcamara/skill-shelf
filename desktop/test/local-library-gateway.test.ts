import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLocalFolder } from '../main/settings/library-choice.ts';
import { LocalLibraryGateway } from '../main/github/local-library-gateway.ts';

test('isLocalFolder tells a drive or absolute path from a git URL', () => {
  assert.deepEqual(['C:/work/lib', 'C:\\work\\lib', '/srv/lib', 'https://github.com/a/b.git', 'git@github.com:a/b.git'].map(isLocalFolder), [true, true, true, false, false]);
});

test('a local Library has no pull requests and refuses the actions that need GitHub, naming the folder', async () => {
  const gateway = new LocalLibraryGateway('C:/work/lib');
  assert.deepEqual(await gateway.openPullRequests(), []);
  assert.equal(await gateway.canMaintain(), false);
  await assert.rejects(gateway.propose(), /Cannot open a pull request: Library "C:\/work\/lib" is a local folder/);
  await assert.rejects(gateway.approve(), /Cannot approve a pull request/);
});

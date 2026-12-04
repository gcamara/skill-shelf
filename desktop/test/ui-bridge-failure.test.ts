import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reasonOf } from '../ui/src/app/bridge/bridge-failure.ts';

test('reasonOf drops the channel Electron names and keeps the reason', () => {
  assert.equal(reasonOf(new Error("Error invoking remote method 'skill-shelf:catalog': Error: git was not found")), 'git was not found');
  assert.equal(reasonOf(new Error('Library "x" is not a GitHub repository')), 'Library "x" is not a GitHub repository');
  assert.equal(reasonOf('plain text'), 'plain text');
});

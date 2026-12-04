import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signBody, verifySignature } from '../src/signature.ts';

test('accepts the signature it produced', () => {
  assert.equal(verifySignature('k', 'body', signBody('k', 'body')), true);
});

test('rejects a wrong secret, a changed body, a missing header and a wrong length', () => {
  const good = signBody('k', 'body');
  assert.equal(verifySignature('other', 'body', good), false);
  assert.equal(verifySignature('k', 'body2', good), false);
  assert.equal(verifySignature('k', 'body', undefined), false);
  assert.equal(verifySignature('k', 'body', 'sha256=abc'), false);
});

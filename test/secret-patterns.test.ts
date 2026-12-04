import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSecrets } from '../src/check/secret-patterns.ts';

// Built by concatenation so this file holds no secret-shaped literal.
const FAKES: Record<string, string> = {
  'private key header': '-----BEGIN RSA ' + 'PRIVATE KEY-----',
  'AWS access key id': 'AKIA' + 'ABCDEFGHIJKLMNOP',
  'GitHub token': 'gh' + 'p_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8',
  'Slack token': 'xox' + 'b-' + '1234567890-abcdefghij',
  'API key (sk- prefix)': 'sk' + '-' + 'abcdefghijklmnopqrstuvwx',
  'Google API key': 'AI' + 'za' + 'SyA1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q',
};

for (const [label, fake] of Object.entries(FAKES)) {
  test(`finds ${label}`, () => {
    assert.deepEqual(findSecrets(`config: ${fake}\n`), [label]);
  });
}

test('returns labels only, never the secret', () => {
  const found = findSecrets(FAKES['AWS access key id'] as string);
  assert.ok(!found.join(' ').includes('AKIA'));
});

test('plain prose has no secrets', () => {
  assert.deepEqual(findSecrets('Use the task-runner skill; sk-short and AKIA are fine.'), []);
});

test('reports each matching pattern once', () => {
  const text = `${FAKES['AWS access key id']} ${FAKES['Slack token']}`;
  assert.deepEqual(findSecrets(text), ['AWS access key id', 'Slack token']);
});

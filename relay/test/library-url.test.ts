import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLibraryUrl } from '../src/library-url.ts';
import { normalizeLibraryUrl as clientNormalize } from '../../src/events/library-url.ts';

const cases: Array<[string, string]> = [
  ['  https://GitHub.com/Acme/Lib.git/ ', 'https://github.com/Acme/Lib'],
  ['https://github.com/acme/lib', 'https://github.com/acme/lib'],
  ['HTTPS://EXAMPLE.org/a.git', 'https://example.org/a'],
  ['not a url', 'not a url'],
];

test('normalises trailing slash, .git and host case', () => {
  for (const [input, expected] of cases) assert.equal(normalizeLibraryUrl(input), expected);
});

test('the Relay and the client copies agree', () => {
  for (const [input] of cases) assert.equal(clientNormalize(input), normalizeLibraryUrl(input));
});

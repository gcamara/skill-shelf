import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSseParser } from '../src/events/sse-parser.ts';

test('parses one event', () => {
  const out = createSseParser().push('event: library-changed\ndata: {"a":1}\nid: abc\n\n');
  assert.deepEqual(out, [{ event: 'library-changed', data: '{"a":1}', id: 'abc' }]);
});

test('handles an event split across chunks, including inside a field name', () => {
  const parser = createSseParser();
  assert.deepEqual(parser.push('eve'), []);
  assert.deepEqual(parser.push('nt: x\ndata: on'), []);
  assert.deepEqual(parser.push('e\n'), []);
  assert.deepEqual(parser.push('\n'), [{ event: 'x', data: 'one', id: null }]);
});

test('handles CRLF, LF and a CRLF split between chunks', () => {
  const parser = createSseParser();
  assert.equal(parser.push('data: a\r\n\r\n').length, 1);
  assert.equal(parser.push('data: b\r').length, 0);
  assert.deepEqual(parser.push('\n\r\n'), [{ event: 'message', data: 'b', id: null }]);
});

test('ignores comments and joins multi-line data', () => {
  const out = createSseParser().push(': heartbeat\n\ndata: one\n: note\ndata: two\n\n');
  assert.deepEqual(out, [{ event: 'message', data: 'one\ntwo', id: null }]);
});

test('returns several events from one chunk and drops blocks without data', () => {
  const out = createSseParser().push('id: 1\n\ndata: a\n\ndata: b\n\n');
  assert.deepEqual(out.map((m) => m.data), ['a', 'b']);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/registry.ts';
import type { LibraryEvent } from '../../src/contracts.ts';

const event = (library: string, commit: string): LibraryEvent => ({ library, commit, publishedAt: '2026-01-01T00:00:00Z' });
const limits = { maxConnections: 2, maxLibraries: 2 };

test('delivers to subscribers of the same normalised Library only', () => {
  const registry = createRegistry(limits);
  const got: string[] = [];
  registry.subscribe('https://H.com/a.git', (c) => got.push(c));
  registry.subscribe('https://h.com/b', () => got.push('wrong'));
  assert.equal(registry.publish(event('https://h.com/a/', 'c1')), 1);
  assert.equal(got.length, 1);
  assert.match(got[0] as string, /event: library-changed\ndata: .*\nid: c1\n\n/);
});

test('a new subscriber learns the latest event', () => {
  const registry = createRegistry(limits);
  registry.publish(event('https://h.com/a', 'c9'));
  const sub = registry.subscribe('https://h.com/a.git', () => {});
  assert.equal(sub?.latest?.commit, 'c9');
});

test('refuses connections beyond the limit and frees a slot on unsubscribe', () => {
  const registry = createRegistry(limits);
  const first = registry.subscribe('u', () => {});
  registry.subscribe('u', () => {});
  assert.equal(registry.subscribe('u', () => {}), null);
  first?.unsubscribe();
  first?.unsubscribe();
  assert.equal(registry.subscriberCount(), 1);
  assert.notEqual(registry.subscribe('u', () => {}), null);
});

test('forgets the oldest Library past the Library limit', () => {
  const registry = createRegistry(limits);
  for (const name of ['a', 'b', 'c']) registry.publish(event(`https://h.com/${name}`, name));
  assert.equal(registry.subscribe('https://h.com/a', () => {})?.latest, null);
  assert.equal(registry.subscribe('https://h.com/c', () => {})?.latest?.commit, 'c');
});

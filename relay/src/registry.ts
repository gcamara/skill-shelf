import type { LibraryEvent } from '../../src/contracts.ts';
import { normalizeLibraryUrl } from './library-url.ts';

export type SendChunk = (chunk: string) => void;

export interface RegistryLimits {
  maxConnections: number;
  maxLibraries: number;
}

export interface Subscription {
  /** Latest event the Relay has seen for the Library, or null. */
  latest: LibraryEvent | null;
  unsubscribe(): void;
}

export interface Registry {
  subscribe(library: string, send: SendChunk): Subscription | null;
  publish(event: LibraryEvent): number;
  subscriberCount(): number;
}

/**
 * Wire form of one event: `event: library-changed`, `data: <json>`, `id: <commit>`.
 *
 * @example formatEvent(event) // 'event: library-changed\ndata: {...}\nid: abc\n\n'
 */
export function formatEvent(event: LibraryEvent): string {
  return `event: library-changed\ndata: ${JSON.stringify(event)}\nid: ${event.commit}\n\n`;
}

/**
 * In-memory pub/sub: open connections per Library and the latest event per Library.
 * Pure, no HTTP, so the limits and fan-out are testable alone. Nothing is persisted.
 *
 * @example const registry = createRegistry({ maxConnections: 5000, maxLibraries: 64 });
 */
export function createRegistry(limits: RegistryLimits): Registry {
  const listeners = new Map<string, Set<SendChunk>>();
  // Map keeps insertion order, so the first key is the oldest remembered Library.
  const latest = new Map<string, LibraryEvent>();
  let open = 0;

  function remember(key: string, event: LibraryEvent): void {
    latest.delete(key);
    latest.set(key, event);
    if (latest.size <= limits.maxLibraries) return;
    const oldest = latest.keys().next().value;
    if (oldest !== undefined) latest.delete(oldest);
  }

  function subscribe(library: string, send: SendChunk): Subscription | null {
    if (open >= limits.maxConnections) return null;
    const key = normalizeLibraryUrl(library);
    const set = listeners.get(key) ?? new Set<SendChunk>();
    listeners.set(key, set);
    set.add(send);
    open += 1;
    let active = true;
    const unsubscribe = (): void => {
      if (!active) return;
      active = false;
      set.delete(send);
      if (set.size === 0) listeners.delete(key);
      open -= 1;
    };
    return { latest: latest.get(key) ?? null, unsubscribe };
  }

  function publish(event: LibraryEvent): number {
    const key = normalizeLibraryUrl(event.library);
    remember(key, event);
    const targets = [...(listeners.get(key) ?? [])];
    const chunk = formatEvent(event);
    for (const send of targets) send(chunk);
    return targets.length;
  }

  return { subscribe, publish, subscriberCount: () => open };
}

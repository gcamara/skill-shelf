import type { LibraryEvent, LibraryEventStream } from '../contracts.ts';
import { normalizeLibraryUrl } from './library-url.ts';
import { createSseParser } from './sse-parser.ts';
import type { SseMessage } from './sse-parser.ts';

type Listener = Parameters<LibraryEventStream['subscribe']>[0];

export interface StreamOptions {
  fetch?: typeof fetch;
  initialDelayMs?: number;
  maxDelayMs?: number;
  /** A connection that lasted this long resets the backoff. */
  stableAfterMs?: number;
  /** Returns [0, 1); injectable so tests are deterministic. */
  random?: () => number;
}

interface Timing {
  initialDelayMs: number;
  maxDelayMs: number;
  stableAfterMs: number;
  random: () => number;
}

/**
 * Parses an SSE message as a LibraryEvent for `libraryUrl`; null when it is another event
 * type, malformed JSON, the wrong shape, or for another Library. The stream never throws
 * on bad data from the network.
 *
 * @example toLibraryEvent({ event: 'library-changed', data: '{...}', id: 'abc' }, url)
 */
export function toLibraryEvent(message: SseMessage, libraryUrl: string): LibraryEvent | null {
  if (message.event !== 'library-changed') return null;
  let value: Partial<LibraryEvent> | null;
  try {
    value = JSON.parse(message.data) as Partial<LibraryEvent> | null;
  } catch {
    return null;
  }
  if (!value || typeof value.library !== 'string' || typeof value.commit !== 'string' || typeof value.publishedAt !== 'string') return null;
  if (normalizeLibraryUrl(value.library) !== normalizeLibraryUrl(libraryUrl)) return null;
  return { library: value.library, commit: value.commit, publishedAt: value.publishedAt };
}

/**
 * A Server-Sent Events subscription to `<relayUrl>/events?library=<libraryUrl>`. Reconnects
 * with doubling backoff (1 s to 60 s, jittered), and calls `onConnected` on every connect
 * because each one is a reason to run a full Sync.
 *
 * @example relayEventStream('https://relay.example.org', libraryUrl).subscribe(listener)
 */
export function relayEventStream(relayUrl: string, libraryUrl: string, options: StreamOptions = {}): LibraryEventStream {
  const doFetch = options.fetch ?? fetch;
  const timing: Timing = {
    initialDelayMs: options.initialDelayMs ?? 1000,
    maxDelayMs: options.maxDelayMs ?? 60_000,
    stableAfterMs: options.stableAfterMs ?? 30_000,
    random: options.random ?? Math.random,
  };
  const url = new URL('/events', relayUrl);
  url.searchParams.set('library', libraryUrl);
  return {
    subscribe(listener) {
      const controller = new AbortController();
      void keepConnected(doFetch, url, libraryUrl, listener, timing, controller.signal);
      return { close: () => controller.abort() };
    },
  };
}

async function keepConnected(doFetch: typeof fetch, url: URL, libraryUrl: string, listener: Listener, timing: Timing, signal: AbortSignal): Promise<void> {
  let backoff = timing.initialDelayMs;
  while (!signal.aborted) {
    const startedAt = Date.now();
    const wasConnected = await readOnce(doFetch, url, libraryUrl, listener, signal);
    if (signal.aborted) return;
    if (wasConnected) listener.onDisconnected();
    if (Date.now() - startedAt >= timing.stableAfterMs) backoff = timing.initialDelayMs;
    await sleep(backoff * (0.5 + timing.random() / 2), signal);
    backoff = Math.min(backoff * 2, timing.maxDelayMs);
  }
}

/** One connection attempt. Resolves true when it connected (so a loss must be reported). */
async function readOnce(doFetch: typeof fetch, url: URL, libraryUrl: string, listener: Listener, signal: AbortSignal): Promise<boolean> {
  let connected = false;
  try {
    const response = await doFetch(url, { signal, headers: { accept: 'text/event-stream' } });
    if (!response.ok || !response.body) return false;
    connected = true;
    listener.onConnected();
    await pump(response.body, libraryUrl, listener);
  } catch {
    // Network error or abort: the caller decides by `signal.aborted`.
  }
  return connected;
}

async function pump(body: ReadableStream<Uint8Array>, libraryUrl: string, listener: Listener): Promise<void> {
  const parser = createSseParser();
  const decoder = new TextDecoder();
  for await (const chunk of body) {
    for (const message of parser.push(decoder.decode(chunk, { stream: true }))) {
      const event = toLibraryEvent(message, libraryUrl);
      if (event) listener.onEvent(event);
    }
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
  });
}

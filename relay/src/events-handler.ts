import type { ServerResponse } from 'node:http';
import { formatEvent } from './registry.ts';
import type { Registry } from './registry.ts';
import { normalizeLibraryUrl } from './library-url.ts';
import { reply } from './publish-handler.ts';
import type { Logger } from './log.ts';

export interface EventsDeps {
  allowed: Set<string> | null;
  registry: Registry;
  heartbeatMs: number;
  log: Logger;
}

/**
 * GET /events?library=<url>: Server-Sent Events. Sends a comment, then the latest known
 * event for the Library (so a reconnecting client learns the current commit), then each
 * new one. A comment every `heartbeatMs` keeps proxies from closing an idle connection.
 *
 * @example handleEvents(res, deps, new URL(req.url!, 'http://x'))
 */
export function handleEvents(res: ServerResponse, deps: EventsDeps, url: URL): void {
  const library = url.searchParams.get('library');
  if (!library) return reply(res, 400, { error: 'query parameter "library" is missing; expected ?library=<git url>' });
  if (deps.allowed && !deps.allowed.has(normalizeLibraryUrl(library))) {
    return reply(res, 403, { error: `library ${JSON.stringify(library)} is not in SHELF_ALLOWED_LIBRARIES` });
  }
  const subscription = deps.registry.subscribe(library, (chunk) => res.write(chunk));
  if (!subscription) return reply(res, 503, { error: 'too many open connections; try again later' });
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    // Tells nginx not to buffer, which would hold events back until the buffer fills.
    'x-accel-buffering': 'no',
  });
  res.write(': connected\n\n');
  if (subscription.latest) res.write(formatEvent(subscription.latest));
  const timer = setInterval(() => res.write(': heartbeat\n\n'), deps.heartbeatMs);
  timer.unref();
  res.on('close', () => {
    clearInterval(timer);
    subscription.unsubscribe();
  });
  deps.log('subscribed', { subscribers: deps.registry.subscriberCount() });
}

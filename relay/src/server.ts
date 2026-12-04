import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { handleEvents } from './events-handler.ts';
import { handlePublish, reply } from './publish-handler.ts';
import { createRegistry } from './registry.ts';
import { normalizeLibraryUrl } from './library-url.ts';
import type { Logger } from './log.ts';

export interface RelayOptions {
  secret: string;
  allowedLibraries?: string[] | null;
  maxConnections?: number;
  maxLibraries?: number;
  heartbeatMs?: number;
  now?: () => Date;
  log?: Logger;
}

/**
 * Builds the Relay as a plain node http.Server (not listening yet), so the entry point
 * and the tests start it the same way.
 *
 * @example createRelay({ secret: 's' }).listen(0)
 */
export function createRelay(options: RelayOptions): Server {
  const registry = createRegistry({ maxConnections: options.maxConnections ?? 5000, maxLibraries: options.maxLibraries ?? 64 });
  const log = options.log ?? (() => {});
  const allowed = options.allowedLibraries ? new Set(options.allowedLibraries.map(normalizeLibraryUrl)) : null;
  const publishDeps = { secret: options.secret, allowed, registry, now: options.now ?? (() => new Date()), log };
  const eventsDeps = { allowed, registry, heartbeatMs: options.heartbeatMs ?? 25_000, log };
  return createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://relay');
    if (req.method === 'POST' && url.pathname === '/publish') {
      void handlePublish(req, res, publishDeps).catch(() => reply(res, 400, { error: 'request body could not be read' }));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/events') return handleEvents(res, eventsDeps, url);
    if (req.method === 'GET' && url.pathname === '/healthz') return reply(res, 200, { ok: true, subscribers: registry.subscriberCount() });
    reply(res, 404, { error: `${req.method} ${url.pathname} is not served; expected POST /publish, GET /events or GET /healthz` });
  });
}

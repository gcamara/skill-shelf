import type { IncomingMessage, ServerResponse } from 'node:http';
import type { LibraryEvent } from '../../src/contracts.ts';
import { verifySignature } from './signature.ts';
import { normalizeLibraryUrl } from './library-url.ts';
import type { Registry } from './registry.ts';
import type { Logger } from './log.ts';

export const MAX_BODY_BYTES = 4096;
export const MAX_AGE_MS = 10 * 60 * 1000;

export interface PublishDeps {
  secret: string;
  allowed: Set<string> | null;
  registry: Registry;
  now: () => Date;
  log: Logger;
}

type Parsed = { event: LibraryEvent } | { problem: string };

/** Reads the body up to the limit; returns null when the limit is crossed. */
async function readBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function reply(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) });
  res.end(text);
}

function badField(field: string, got: unknown, expected: string): { problem: string } {
  return { problem: `field "${field}" is ${JSON.stringify(got)}; expected ${expected}` };
}

/**
 * Validates a parsed body as a LibraryEvent. Names the first offending field.
 *
 * @example parseEvent('{"library":"u","commit":"c","publishedAt":"2026-01-01T00:00:00Z"}', new Date())
 */
export function parseEvent(raw: string, now: Date): Parsed {
  let value: Record<string, unknown>;
  try {
    value = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { problem: 'body is not valid JSON; expected {"library","commit","publishedAt"}' };
  }
  if (typeof value !== 'object' || value === null) return badField('body', value, 'a JSON object');
  const { library, commit, publishedAt } = value;
  if (typeof library !== 'string' || library.trim() === '') return badField('library', library, 'a non-empty git URL string');
  if (typeof commit !== 'string' || !/^[0-9a-f]{7,64}$/i.test(commit)) return badField('commit', commit, 'a hex commit id of 7 to 64 characters');
  if (typeof publishedAt !== 'string' || Number.isNaN(Date.parse(publishedAt))) return badField('publishedAt', publishedAt, 'an ISO 8601 instant');
  if (Math.abs(now.getTime() - Date.parse(publishedAt)) > MAX_AGE_MS) {
    return { problem: `field "publishedAt" is ${JSON.stringify(publishedAt)}; expected within 10 minutes of now (replay guard)` };
  }
  return { event: { library, commit, publishedAt } };
}

/**
 * POST /publish: 413 over 4 KB, 401 bad signature, 400 malformed or stale, 403 Library not
 * allowed, 202 accepted. The signature is checked on the raw bytes before any parsing.
 *
 * @example server.on('request', (req, res) => handlePublish(req, res, deps))
 */
export async function handlePublish(req: IncomingMessage, res: ServerResponse, deps: PublishDeps): Promise<void> {
  const raw = await readBody(req);
  if (raw === null) return reply(res, 413, { error: `body is over ${MAX_BODY_BYTES} bytes` });
  const header = req.headers['x-shelf-signature'];
  if (!verifySignature(deps.secret, raw, typeof header === 'string' ? header : undefined)) {
    deps.log('publish-rejected', { status: 401 });
    return reply(res, 401, { error: 'X-Shelf-Signature is missing or does not match; expected sha256=<hex HMAC-SHA256 of the raw body>' });
  }
  const parsed = parseEvent(raw, deps.now());
  if ('problem' in parsed) return reply(res, 400, { error: parsed.problem });
  if (deps.allowed && !deps.allowed.has(normalizeLibraryUrl(parsed.event.library))) {
    return reply(res, 403, { error: `library ${JSON.stringify(parsed.event.library)} is not in SHELF_ALLOWED_LIBRARIES` });
  }
  const delivered = deps.registry.publish(parsed.event);
  deps.log('published', { commit: parsed.event.commit, delivered });
  reply(res, 202, { ok: true, delivered });
}

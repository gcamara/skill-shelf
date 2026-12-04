import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRelay } from '../src/server.ts';
import type { RelayOptions } from '../src/server.ts';
import { signBody } from '../src/signature.ts';

export const SECRET = 'test-secret';
export const LIBRARY = 'https://github.com/acme/library.git';

export interface Running {
  server: Server;
  url: string;
  stop(): Promise<void>;
}

/** Starts a Relay on an ephemeral localhost port. */
export async function startRelay(options: Partial<RelayOptions> = {}): Promise<Running> {
  const server = createRelay({ secret: SECRET, heartbeatMs: 50, ...options });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const stop = (): Promise<void> => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(() => resolve()));
  };
  return { server, url, stop };
}

export function eventBody(commit: string, publishedAt = new Date().toISOString(), library = LIBRARY): string {
  return JSON.stringify({ library, commit, publishedAt });
}

/** POSTs a body signed with the test secret unless `signature` overrides it. */
export function publish(base: string, body: string, signature: string | undefined = signBody(SECRET, body)): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (signature !== '') headers['x-shelf-signature'] = signature;
  return fetch(`${base}/publish`, { method: 'POST', body, headers });
}

/** Reads from an SSE response until `text` shows up or the timeout passes. */
export async function readUntil(response: Response, text: string, timeoutMs = 2000): Promise<string> {
  const reader = (response.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let seen = '';
  const deadline = Date.now() + timeoutMs;
  while (!seen.includes(text) && Date.now() < deadline) {
    const { value, done } = await reader.read();
    if (done) break;
    seen += decoder.decode(value, { stream: true });
  }
  void reader.cancel();
  return seen;
}

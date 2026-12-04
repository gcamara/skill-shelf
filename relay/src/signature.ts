import { createHmac, timingSafeEqual } from 'node:crypto';

const PREFIX = 'sha256=';

/**
 * The `X-Shelf-Signature` header value for a raw body.
 *
 * @example signBody('s3cret', '{"a":1}') // 'sha256=...'
 */
export function signBody(secret: string, rawBody: string): string {
  return PREFIX + createHmac('sha256', secret).update(rawBody).digest('hex');
}

/**
 * True when `header` is the HMAC-SHA256 of `rawBody` under `secret`. Compares in constant
 * time, so response timing does not leak how many leading characters matched.
 *
 * @example verifySignature('s3cret', body, req.headers['x-shelf-signature'])
 */
export function verifySignature(secret: string, rawBody: string, header: string | undefined): boolean {
  if (header === undefined) return false;
  const expected = Buffer.from(signBody(secret, rawBody));
  const given = Buffer.from(header);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

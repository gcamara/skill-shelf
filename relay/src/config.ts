export interface RelayConfig {
  port: number;
  secret: string;
  /** Normalised later by the handlers; null means every Library is allowed. */
  allowedLibraries: string[] | null;
}

/**
 * Reads PORT, SHELF_RELAY_SECRET and SHELF_ALLOWED_LIBRARIES. Throws a sentence when the
 * secret is missing, so the process refuses to start rather than accept unsigned events.
 *
 * @example readConfig({ SHELF_RELAY_SECRET: 'x' }).port // 8080
 */
export function readConfig(env: Record<string, string | undefined>): RelayConfig {
  const secret = env.SHELF_RELAY_SECRET?.trim();
  if (!secret) {
    throw new Error('SHELF_RELAY_SECRET is not set. Set it to the shared secret the publish workflow signs with (got an empty value).');
  }
  const port = Number(env.PORT ?? '8080');
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT is "${env.PORT}"; expected an integer from 0 to 65535.`);
  }
  const list = (env.SHELF_ALLOWED_LIBRARIES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return { port, secret, allowedLibraries: list.length > 0 ? list : null };
}

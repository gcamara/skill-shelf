import { createHmac } from 'node:crypto';

export interface PublishEnv {
  RELAY_URL?: string;
  RELAY_SECRET?: string;
  LIBRARY_URL?: string;
  COMMIT?: string;
}

/**
 * Posts one signed Library Event to the Relay. Run by the publish-event workflow after a
 * merge to main. Returns the HTTP status; throws naming the missing variable.
 *
 * @example await publishEvent(process.env, fetch, new Date())
 */
export async function publishEvent(env: PublishEnv, send: typeof fetch, now: Date): Promise<number> {
  for (const name of ['RELAY_URL', 'RELAY_SECRET', 'LIBRARY_URL', 'COMMIT'] as const) {
    if (!env[name]) throw new Error(`${name} is not set; expected RELAY_URL, RELAY_SECRET, LIBRARY_URL and COMMIT in the environment.`);
  }
  const body = JSON.stringify({ library: env.LIBRARY_URL, commit: env.COMMIT, publishedAt: now.toISOString() });
  const signature = 'sha256=' + createHmac('sha256', env.RELAY_SECRET as string).update(body).digest('hex');
  const url = new URL('/publish', env.RELAY_URL);
  const response = await send(url, { method: 'POST', body, headers: { 'content-type': 'application/json', 'x-shelf-signature': signature } });
  if (response.status !== 202) throw new Error(`Relay answered ${response.status} ${await response.text()}; expected 202.`);
  return response.status;
}

if (import.meta.main) {
  publishEvent(process.env, fetch, new Date())
    .then(() => console.log('published'))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    });
}

import type { DeviceFlowGateway, DeviceGrant, HttpClient, Sleeper } from '../ports.ts';

export const DEVICE_CODE_URL = 'https://github.com/login/device/code';
export const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const DEVICE_GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code';
const SLOW_DOWN_STEP_SECONDS = 5;

interface ApiDeviceCode {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

interface ApiTokenAnswer {
  access_token?: string;
  error?: string;
  interval?: number;
}

/**
 * GitHub's device flow: ask for a code, then poll for the token no faster than
 * GitHub's `interval`, backing off on `slow_down` and stopping at expiry.
 *
 * Endpoints: POST https://github.com/login/device/code,
 * POST https://github.com/login/oauth/access_token.
 *
 * @example const grant = await flow.start(clientId); const token = await flow.awaitToken(clientId, grant)
 */
export class GitHubDeviceFlow implements DeviceFlowGateway {
  private readonly http: HttpClient;
  private readonly sleeper: Sleeper;
  private readonly now: () => Date;

  constructor(http: HttpClient, sleeper: Sleeper, now: () => Date) {
    this.http = http;
    this.sleeper = sleeper;
    this.now = now;
  }

  async start(clientId: string): Promise<DeviceGrant> {
    const response = await this.http.send({ method: 'POST', url: DEVICE_CODE_URL, headers: { Accept: 'application/json' }, body: { client_id: clientId } });
    const body = response.json as ApiDeviceCode | null;
    if (response.status >= 400 || body === null || body.device_code === undefined) {
      throw new Error(`GitHub refused the device code request for client id "${clientId}" (status ${response.status}); expected a device_code in the answer.`);
    }
    const expiresAt = new Date(this.now().getTime() + body.expires_in * 1000);
    return { deviceCode: body.device_code, userCode: body.user_code, verificationUrl: body.verification_uri, expiresAt, intervalSeconds: body.interval };
  }

  async awaitToken(clientId: string, grant: DeviceGrant): Promise<string> {
    let interval = grant.intervalSeconds;
    while (this.now() < grant.expiresAt) {
      await this.sleeper.sleep(interval * 1000);
      const answer = await this.poll(clientId, grant);
      if (answer.access_token !== undefined) return answer.access_token;
      interval = nextInterval(answer, interval);
    }
    throw new Error(`Sign-in expired at ${grant.expiresAt.toISOString()} before the code ${grant.userCode} was entered; expected it within the grant's lifetime.`);
  }

  private async poll(clientId: string, grant: DeviceGrant): Promise<ApiTokenAnswer> {
    const body = { client_id: clientId, device_code: grant.deviceCode, grant_type: DEVICE_GRANT_TYPE };
    const response = await this.http.send({ method: 'POST', url: ACCESS_TOKEN_URL, headers: { Accept: 'application/json' }, body });
    const answer = (response.json ?? {}) as ApiTokenAnswer;
    if (answer.access_token === undefined && !isRetryable(answer.error)) {
      throw new Error(`GitHub ended the sign-in with "${answer.error ?? `status ${response.status}`}"; expected a token or authorization_pending.`);
    }
    return answer;
  }
}

function isRetryable(error: string | undefined): boolean {
  return error === 'authorization_pending' || error === 'slow_down';
}

function nextInterval(answer: ApiTokenAnswer, current: number): number {
  if (answer.error !== 'slow_down') return current;
  return answer.interval ?? current + SLOW_DOWN_STEP_SECONDS;
}

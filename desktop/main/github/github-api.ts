import type { HttpClient, HttpRequest, TokenVault } from '../ports.ts';

export const GITHUB_API_URL = 'https://api.github.com';

/**
 * Authenticated JSON calls against the GitHub REST API. Reads the token from
 * the vault for each call so signing out takes effect at once; the token goes
 * into the Authorization header and nowhere else.
 *
 * @example const user = await api.get('/user')
 */
export class GitHubApi {
  private readonly http: HttpClient;
  private readonly vault: TokenVault;
  private readonly baseUrl: string;

  constructor(http: HttpClient, vault: TokenVault, baseUrl: string = GITHUB_API_URL) {
    this.http = http;
    this.vault = vault;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  get(path: string): Promise<unknown> {
    return this.call({ method: 'GET', path });
  }

  post(path: string, body: unknown): Promise<unknown> {
    return this.call({ method: 'POST', path, body });
  }

  /** Like `get`, but a 404 is an answer (the file or ref is not there), not an error. */
  async getOrNull(path: string): Promise<unknown> {
    return this.call({ method: 'GET', path, allowNotFound: true });
  }

  private async call(input: { method: HttpRequest['method']; path: string; body?: unknown; allowNotFound?: boolean }): Promise<unknown> {
    const token = this.vault.load();
    if (token === null) throw new Error(`Cannot call GitHub ${input.method} ${input.path}: not signed in; expected a stored access token.`);
    const request: HttpRequest = { method: input.method, url: `${this.baseUrl}${input.path}`, headers: authHeaders(token), body: input.body };
    const response = await this.http.send(request);
    if (response.status === 404 && input.allowNotFound === true) return null;
    if (response.status >= 400) throw new Error(`GitHub ${input.method} ${input.path} failed with status ${response.status}: ${messageOf(response.json)}`);
    return response.json;
  }
}

function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function messageOf(json: unknown): string {
  if (typeof json === 'object' && json !== null && 'message' in json) return String((json as { message: unknown }).message);
  return 'no message in the response body';
}

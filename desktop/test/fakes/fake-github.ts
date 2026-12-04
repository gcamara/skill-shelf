import type { PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { DeviceFlowGateway, DeviceGrant, GitHubGateway, GitHubUser, HttpClient, HttpRequest, HttpResponse, ProposalRequest } from '../../main/ports.ts';

export function pullRequestFixture(overrides: Partial<PullRequestSummary> = {}): PullRequestSummary {
  return { number: 7, title: 'Promote tdd', url: 'https://github.com/acme/shelf/pull/7', author: '@bo', items: ['tdd'], waitsOnMe: false, checkState: 'passing', ...overrides };
}

export class FakeGitHubGateway implements GitHubGateway {
  user: GitHubUser = { handle: '@ana', avatarUrl: 'https://avatars.test/ana' };
  maintainer = false;
  pulls: PullRequestSummary[] = [];
  approved: number[] = [];
  proposals: ProposalRequest[] = [];
  listFailure: Error | null = null;

  async currentUser(): Promise<GitHubUser> {
    return this.user;
  }

  async canMaintain(): Promise<boolean> {
    return this.maintainer;
  }

  async openPullRequests(): Promise<PullRequestSummary[]> {
    if (this.listFailure !== null) throw this.listFailure;
    return this.pulls;
  }

  async approve(pullRequestNumber: number): Promise<void> {
    this.approved.push(pullRequestNumber);
  }

  async propose(request: ProposalRequest): Promise<PullRequestSummary> {
    this.proposals.push(request);
    return pullRequestFixture({ title: `${request.change.kind} ${request.change.name}` });
  }
}

export class FakeDeviceFlow implements DeviceFlowGateway {
  token: string | Error = 'gho_faketoken';
  grant: DeviceGrant = { deviceCode: 'dev', userCode: 'ABCD-1234', verificationUrl: 'https://github.com/login/device', expiresAt: new Date('2026-01-01T00:15:00.000Z'), intervalSeconds: 5 };

  async start(): Promise<DeviceGrant> {
    return this.grant;
  }

  async awaitToken(): Promise<string> {
    if (this.token instanceof Error) throw this.token;
    return this.token;
  }
}

/** Answers requests from a list of rules, first match wins; records everything it was asked. */
export class FakeHttpClient implements HttpClient {
  readonly requests: HttpRequest[] = [];
  private readonly rules: { method: string; urlPart: string; responses: HttpResponse[] }[] = [];

  on(method: HttpRequest['method'], urlPart: string, ...responses: HttpResponse[]): this {
    this.rules.push({ method, urlPart, responses });
    return this;
  }

  async send(request: HttpRequest): Promise<HttpResponse> {
    this.requests.push(request);
    const rule = this.rules.find((candidate) => candidate.method === request.method && request.url.includes(candidate.urlPart));
    if (rule === undefined) throw new Error(`FakeHttpClient has no rule for ${request.method} ${request.url}`);
    const next = rule.responses.length > 1 ? rule.responses.shift() : rule.responses[0];
    if (next === undefined) throw new Error(`FakeHttpClient rule for ${request.url} has no response`);
    return next;
  }
}

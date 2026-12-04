import type { PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { GitHubGateway, GitHubUser, ProposalRequest } from '../ports.ts';
import type { GitHubApi } from './github-api.ts';
import { ProposalWriter } from './proposal-writer.ts';
import { readOpenPullRequests } from './pull-request-reader.ts';
import type { RepositoryRef } from './repository-ref.ts';

interface ApiUser {
  login: string;
  avatar_url: string;
}

interface ApiRepoPermissions {
  permissions?: { admin?: boolean; maintain?: boolean; push?: boolean };
}

/**
 * The GitHub gateway over the REST API of one Library repository.
 *
 * Endpoints it calls: GET /user, GET /repos/{o}/{r}, POST .../pulls/{n}/reviews, plus
 * those of `readOpenPullRequests` and `ProposalWriter`.
 *
 * @example const gateway = new RestGitHubGateway(api, parseRepositoryRef(url), () => new Date())
 */
export class RestGitHubGateway implements GitHubGateway {
  private readonly api: GitHubApi;
  private readonly repository: RepositoryRef;
  private readonly writer: ProposalWriter;

  constructor(api: GitHubApi, repository: RepositoryRef, now: () => Date) {
    this.api = api;
    this.repository = repository;
    this.writer = new ProposalWriter(api, repository, now);
  }

  async currentUser(): Promise<GitHubUser> {
    const user = (await this.api.get('/user')) as ApiUser;
    return { handle: `@${user.login}`, avatarUrl: user.avatar_url };
  }

  async canMaintain(): Promise<boolean> {
    const repo = (await this.api.get(this.repoPath())) as ApiRepoPermissions;
    const permissions = repo.permissions;
    return permissions?.admin === true || permissions?.maintain === true || permissions?.push === true;
  }

  openPullRequests(handle: string): Promise<PullRequestSummary[]> {
    return readOpenPullRequests(this.api, this.repository, handle);
  }

  async approve(pullRequestNumber: number): Promise<void> {
    await this.api.post(`${this.repoPath()}/pulls/${pullRequestNumber}/reviews`, { event: 'APPROVE' });
  }

  propose(request: ProposalRequest): Promise<PullRequestSummary> {
    return this.writer.open(request);
  }

  private repoPath(): string {
    return `/repos/${this.repository.owner}/${this.repository.repo}`;
  }
}

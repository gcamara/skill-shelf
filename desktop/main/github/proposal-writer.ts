import type { PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { ProposalRequest } from '../ports.ts';
import type { ChangePlan, RepositoryFiles, TreeEntry } from './change-plan.ts';
import { CODEOWNERS_PATH, SHELF_YML_PATH, planChange } from './change-plan.ts';
import type { GitHubApi } from './github-api.ts';
import type { RepositoryRef } from './repository-ref.ts';

interface ApiRepo {
  default_branch: string;
}
interface ApiSha {
  sha: string;
}
interface ApiCommit {
  tree: { sha: string };
}
interface ApiTree {
  tree: TreeEntry[];
  truncated?: boolean;
}
interface ApiContent {
  content: string;
  encoding: string;
}
interface ApiCreatedPull {
  number: number;
  title: string;
  html_url: string;
  user: { login: string };
}

/**
 * Opens a pull request for one change: reads what the change needs, writes
 * it as one commit through the Git Data API, creates the branch and opens the
 * pull request.
 *
 * Endpoints: GET /repos/{o}/{r}, GET .../git/ref/heads/{base}, GET .../git/commits/{sha},
 * GET .../git/trees/{sha}?recursive=1, GET .../contents/{path}?ref={base},
 * POST .../git/trees, POST .../git/commits, POST .../git/refs, POST .../pulls.
 *
 * @example const pr = await new ProposalWriter(api, repository, () => new Date()).open(request)
 */
export class ProposalWriter {
  private readonly api: GitHubApi;
  private readonly base: string;
  private readonly now: () => Date;

  constructor(api: GitHubApi, repository: RepositoryRef, now: () => Date) {
    this.api = api;
    this.base = `/repos/${repository.owner}/${repository.repo}`;
    this.now = now;
  }

  async open(request: ProposalRequest): Promise<PullRequestSummary> {
    const repo = (await this.api.get(this.base)) as ApiRepo;
    const head = (await this.api.get(`${this.base}/git/ref/heads/${repo.default_branch}`)) as { object: ApiSha };
    const commit = (await this.api.get(`${this.base}/git/commits/${head.object.sha}`)) as ApiCommit;
    const files = await this.readFiles(commit.tree.sha, repo.default_branch);
    const plan = planChange(request.change, request.skill, files, this.now());
    const created = await this.commitPlan(plan, { parent: head.object.sha, baseTree: commit.tree.sha });
    await this.api.post(`${this.base}/git/refs`, { ref: `refs/heads/${plan.branch}`, sha: created });
    return this.openPull(plan, repo.default_branch);
  }

  private async readFiles(treeSha: string, branch: string): Promise<RepositoryFiles> {
    const tree = (await this.api.get(`${this.base}/git/trees/${treeSha}?recursive=1`)) as ApiTree;
    if (tree.truncated === true) throw new Error(`The Library tree ${treeSha} is too large for one listing (GitHub truncated it); expected a smaller repository.`);
    const [codeowners, shelfYml] = await Promise.all([this.readText(CODEOWNERS_PATH, branch), this.readText(SHELF_YML_PATH, branch)]);
    return { entries: tree.tree, codeowners, shelfYml };
  }

  private async readText(path: string, ref: string): Promise<string | null> {
    const file = (await this.api.getOrNull(`${this.base}/contents/${path}?ref=${encodeURIComponent(ref)}`)) as ApiContent | null;
    if (file === null) return null;
    if (file.encoding !== 'base64') throw new Error(`GitHub returned "${path}" with encoding "${file.encoding}"; expected base64.`);
    return Buffer.from(file.content, 'base64').toString('utf8');
  }

  private async commitPlan(plan: ChangePlan, base: { parent: string; baseTree: string }): Promise<string> {
    const tree = (await this.api.post(`${this.base}/git/trees`, { base_tree: base.baseTree, tree: plan.tree })) as ApiSha;
    const commit = (await this.api.post(`${this.base}/git/commits`, { message: plan.commitMessage, tree: tree.sha, parents: [base.parent] })) as ApiSha;
    return commit.sha;
  }

  private async openPull(plan: ChangePlan, baseBranch: string): Promise<PullRequestSummary> {
    const created = (await this.api.post(`${this.base}/pulls`, { title: plan.title, head: plan.branch, base: baseBranch, body: plan.body })) as ApiCreatedPull;
    return { number: created.number, title: created.title, url: created.html_url, author: `@${created.user.login}`, items: [plan.itemName], waitsOnMe: false, checkState: 'pending' };
  }
}

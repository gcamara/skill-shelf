import type { PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { GitHubApi } from './github-api.ts';
import type { RepositoryRef } from './repository-ref.ts';

interface ApiPull {
  number: number;
  title: string;
  html_url: string;
  user: { login: string };
  head: { sha: string };
  requested_reviewers?: { login: string }[];
}

interface ApiFile {
  filename: string;
}

interface ApiCombinedStatus {
  state: string;
  total_count: number;
}

interface ApiCheckRuns {
  check_runs: { status: string; conclusion: string | null }[];
}

type CheckState = PullRequestSummary['checkState'];

const ITEM_PATH = /^skills\/(?:always-on|core|domain\/[^/]+)\/([^/]+)\//;
const FAILING_CONCLUSIONS: readonly string[] = ['failure', 'timed_out', 'cancelled', 'action_required'];

/**
 * Open pull requests of the Library, each with the Skills it touches, whether
 * the person's review is requested and the state of its checks.
 *
 * Endpoints: GET /repos/{o}/{r}/pulls, GET .../pulls/{n}/files,
 * GET .../commits/{sha}/status, GET .../commits/{sha}/check-runs.
 *
 * @example const open = await readOpenPullRequests(api, repository, '@ana')
 */
export async function readOpenPullRequests(api: GitHubApi, repository: RepositoryRef, handle: string): Promise<PullRequestSummary[]> {
  const base = `/repos/${repository.owner}/${repository.repo}`;
  const pulls = (await api.get(`${base}/pulls?state=open&per_page=50`)) as ApiPull[];
  return Promise.all(pulls.map((pull) => summarize(api, base, pull, handle)));
}

async function summarize(api: GitHubApi, base: string, pull: ApiPull, handle: string): Promise<PullRequestSummary> {
  const [items, checkState] = await Promise.all([readItems(api, base, pull.number), readCheckState(api, base, pull.head.sha)]);
  const wanted = (pull.requested_reviewers ?? []).some((reviewer) => `@${reviewer.login}`.toLowerCase() === handle.toLowerCase());
  return { number: pull.number, title: pull.title, url: pull.html_url, author: `@${pull.user.login}`, items, waitsOnMe: wanted, checkState };
}

async function readItems(api: GitHubApi, base: string, number: number): Promise<string[]> {
  const files = (await api.get(`${base}/pulls/${number}/files?per_page=100`)) as ApiFile[];
  return itemNamesOf(files.map((file) => file.filename));
}

/**
 * The Skill names that a list of changed file paths touches.
 *
 * @example itemNamesOf(['skills/core/tdd/SKILL.md', 'README.md']) // ['tdd']
 */
export function itemNamesOf(paths: string[]): string[] {
  const names = paths.map((path) => ITEM_PATH.exec(path)?.[1]).filter((name): name is string => name !== undefined);
  return [...new Set(names)];
}

async function readCheckState(api: GitHubApi, base: string, sha: string): Promise<CheckState> {
  const [status, runs] = await Promise.all([api.get(`${base}/commits/${sha}/status`), api.get(`${base}/commits/${sha}/check-runs`)]);
  return combineChecks(status as ApiCombinedStatus, runs as ApiCheckRuns);
}

/**
 * Failing wins over pending, pending over passing; no checks at all counts as
 * pending because nothing has vouched for the change yet.
 *
 * @example combineChecks({ state: 'success', total_count: 1 }, { check_runs: [] }) // 'passing'
 */
export function combineChecks(status: ApiCombinedStatus, runs: ApiCheckRuns): CheckState {
  const states: CheckState[] = runs.check_runs.map(runState);
  if (status.total_count > 0) states.push(statusState(status.state));
  if (states.includes('failing')) return 'failing';
  if (states.length === 0 || states.includes('pending')) return 'pending';
  return 'passing';
}

function runState(run: { status: string; conclusion: string | null }): CheckState {
  if (run.status !== 'completed') return 'pending';
  return run.conclusion !== null && FAILING_CONCLUSIONS.includes(run.conclusion) ? 'failing' : 'passing';
}

function statusState(state: string): CheckState {
  if (state === 'success') return 'passing';
  return state === 'failure' || state === 'error' ? 'failing' : 'pending';
}

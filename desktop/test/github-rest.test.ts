import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GitHubApi } from '../main/github/github-api.ts';
import { ProposalWriter } from '../main/github/proposal-writer.ts';
import { combineChecks, itemNamesOf, readOpenPullRequests } from '../main/github/pull-request-reader.ts';
import { parseRepositoryRef } from '../main/github/repository-ref.ts';
import { RestGitHubGateway } from '../main/github/rest-gateway.ts';
import { skillFixture } from './fakes/fake-library.ts';
import { FakeHttpClient } from './fakes/fake-github.ts';
import { MemoryTokenVault } from './fakes/fake-ports.ts';

const REPO = { owner: 'acme', repo: 'shelf' };
const ok = (json: unknown) => ({ status: 200, json });

function apiWith(http: FakeHttpClient, token: string | null = 'tok'): GitHubApi {
  return new GitHubApi(http, new MemoryTokenVault(token), 'https://api.test');
}

test('parseRepositoryRef reads https and ssh forms and rejects others naming the URL', () => {
  assert.deepEqual(parseRepositoryRef('https://github.com/acme/shelf.git'), REPO);
  assert.deepEqual(parseRepositoryRef('git@github.com:acme/shelf.git'), REPO);
  assert.throws(() => parseRepositoryRef('https://gitlab.com/a/b.git'), /"https:\/\/gitlab.com\/a\/b.git" is not a GitHub repository/);
});

test('the API sends the token as a bearer header, maps errors with the message and refuses without a token', async () => {
  const http = new FakeHttpClient().on('GET', '/user', ok({ login: 'ana' })).on('GET', '/boom', { status: 403, json: { message: 'nope' } }).on('GET', '/gone', { status: 404, json: null });
  const api = apiWith(http);
  await api.get('/user');
  assert.equal(http.requests[0]?.headers['Authorization'], 'Bearer tok');
  await assert.rejects(api.get('/boom'), /GET \/boom failed with status 403: nope/);
  assert.equal(await api.getOrNull('/gone'), null);
  await assert.rejects(apiWith(http, null).get('/user'), /not signed in/);
});

test('itemNamesOf takes Skill names from skills paths in any Tier and Area', () => {
  assert.deepEqual(itemNamesOf(['skills/core/tdd/SKILL.md', 'skills/domain/web/fix/refs/a.md', 'skills/always-on/safe/SKILL.md', 'README.md', 'skills/core/tdd/x.md']), ['tdd', 'fix', 'safe']);
});

test('combineChecks: failing beats pending beats passing, none is pending', () => {
  assert.equal(combineChecks({ state: 'pending', total_count: 0 }, { check_runs: [] }), 'pending');
  assert.equal(combineChecks({ state: 'success', total_count: 1 }, { check_runs: [{ status: 'completed', conclusion: 'success' }] }), 'passing');
  assert.equal(combineChecks({ state: 'success', total_count: 1 }, { check_runs: [{ status: 'in_progress', conclusion: null }] }), 'pending');
  assert.equal(combineChecks({ state: 'success', total_count: 1 }, { check_runs: [{ status: 'completed', conclusion: 'failure' }] }), 'failing');
  assert.equal(combineChecks({ state: 'failure', total_count: 1 }, { check_runs: [] }), 'failing');
});

test('open pull requests carry items, review request and check state', async () => {
  const http = new FakeHttpClient()
    .on('GET', '/pulls?state=open', ok([{ number: 3, title: 'Promote tdd', html_url: 'u3', user: { login: 'bo' }, head: { sha: 'h3' }, requested_reviewers: [{ login: 'Ana' }] }]))
    .on('GET', '/pulls/3/files', ok([{ filename: 'skills/core/tdd/SKILL.md' }]))
    .on('GET', '/commits/h3/status', ok({ state: 'success', total_count: 1 }))
    .on('GET', '/commits/h3/check-runs', ok({ check_runs: [] }));
  const [pr] = await readOpenPullRequests(apiWith(http), REPO, '@ana');
  assert.deepEqual(pr, { number: 3, title: 'Promote tdd', url: 'u3', author: '@bo', items: ['tdd'], waitsOnMe: true, checkState: 'passing' });
});

test('gateway: current user, maintainer by push permission, and approve posts an APPROVE review', async () => {
  const http = new FakeHttpClient().on('GET', '/user', ok({ login: 'ana', avatar_url: 'av' })).on('GET', '/repos/acme/shelf', ok({ permissions: { push: true } })).on('POST', '/pulls/9/reviews', ok({}));
  const gateway = new RestGitHubGateway(apiWith(http), REPO, () => new Date());
  assert.deepEqual(await gateway.currentUser(), { handle: '@ana', avatarUrl: 'av' });
  assert.equal(await gateway.canMaintain(), true);
  await gateway.approve(9);
  assert.deepEqual(http.requests.at(-1)?.body, { event: 'APPROVE' });
});

test('gateway: a read-only permission set is not a Maintainer', async () => {
  const http = new FakeHttpClient().on('GET', '/repos/acme/shelf', ok({ permissions: { pull: true } }));
  assert.equal(await new RestGitHubGateway(apiWith(http), REPO, () => new Date()).canMaintain(), false);
});

function proposalHttp(): FakeHttpClient {
  const text = (value: string) => ok({ content: Buffer.from(value).toString('base64'), encoding: 'base64' });
  return new FakeHttpClient()
    .on('GET', '/repos/acme/shelf/git/ref/heads/main', ok({ object: { sha: 'head1' } }))
    .on('GET', '/git/commits/head1', ok({ tree: { sha: 'tree1' } }))
    .on('GET', '/git/trees/tree1', ok({ tree: [{ path: 'skills/core/tdd/SKILL.md', mode: '100644', type: 'blob', sha: 's1' }] }))
    .on('GET', '/contents/.github/CODEOWNERS', text('/skills/core/tdd/ @ana\n'))
    .on('GET', '/contents/shelf.yml', { status: 404, json: null })
    .on('GET', '/repos/acme/shelf', ok({ default_branch: 'main' }))
    .on('POST', '/git/trees', ok({ sha: 'tree2' }))
    .on('POST', '/git/commits', ok({ sha: 'commit2' }))
    .on('POST', '/git/refs', ok({}))
    .on('POST', '/pulls', ok({ number: 12, title: 'Retire tdd', html_url: 'u12', user: { login: 'ana' } }));
}

test('propose writes one commit through the Git Data API, creates the branch and opens the pull request', async () => {
  const http = proposalHttp();
  const writer = new ProposalWriter(apiWith(http), REPO, () => new Date('2026-03-01T10:20:30.000Z'));
  const pr = await writer.open({ change: { kind: 'retire', name: 'tdd' }, skill: skillFixture() });
  const calls = http.requests.filter((request) => request.method === 'POST');
  assert.deepEqual(calls.map((call) => call.url.replace('https://api.test', '')), ['/repos/acme/shelf/git/trees', '/repos/acme/shelf/git/commits', '/repos/acme/shelf/git/refs', '/repos/acme/shelf/pulls']);
  assert.equal((calls[0]?.body as { base_tree: string }).base_tree, 'tree1');
  assert.deepEqual(calls[1]?.body, { message: 'Retire tdd', tree: 'tree2', parents: ['head1'] });
  assert.deepEqual(calls[2]?.body, { ref: 'refs/heads/skill-shelf/retire-tdd-20260301102030', sha: 'commit2' });
  assert.deepEqual(calls[3]?.body && (calls[3].body as { base: string; head: string }).base, 'main');
  assert.deepEqual(pr, { number: 12, title: 'Retire tdd', url: 'u12', author: '@ana', items: ['tdd'], waitsOnMe: false, checkState: 'pending' });
});

test('a truncated tree stops the proposal before anything is written', async () => {
  const writer = new ProposalWriter(apiWith(new FakeHttpClient()
    .on('GET', '/repos/acme/shelf/git/ref/heads/main', ok({ object: { sha: 'head1' } }))
    .on('GET', '/git/commits/head1', ok({ tree: { sha: 'tree1' } }))
    .on('GET', '/git/trees/tree1', ok({ tree: [], truncated: true }))
    .on('GET', '/repos/acme/shelf', ok({ default_branch: 'main' }))), REPO, () => new Date());
  await assert.rejects(writer.open({ change: { kind: 'retire', name: 'tdd' }, skill: skillFixture() }), /too large for one listing/);
});

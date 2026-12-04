import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CheckFailedError } from '../main/github/skill-check.ts';
import type { DeskPush } from '../shared/desktop-bridge.ts';
import { makeDesk, settle } from './fakes/desk-fixture.ts';
import { installationFixture, settingsFixture, snapshotFixture } from './fakes/fake-library.ts';
import { pullRequestFixture } from './fakes/fake-github.ts';
import { changeFixture } from './fakes/fake-ports.ts';

async function signedIn(maintainer = false, handle = '@ana') {
  const desk = makeDesk();
  desk.github.maintainer = maintainer;
  desk.github.user = { handle, avatarUrl: 'av' };
  await desk.controller.beginSignIn();
  await settle();
  return desk;
}

test('overview: library, commit, tools, no relay, signed out, sign-in available', async () => {
  const { controller } = makeDesk();
  const overview = await controller.overview();
  assert.deepEqual([overview.libraryUrl, overview.commit, overview.relay, overview.lastSyncAt, overview.person, overview.signInAvailable], ['https://github.com/acme/shelf.git', 'abc123', 'none', null, null, true]);
  assert.deepEqual(overview.tools.map((tool) => [tool.tool, tool.detected, tool.mandatory]), [['claude-code', true, ['safe-shell']], ['codex', false, []]]);
});

test('overview survives an offline Library: empty commit, no sign-in', async () => {
  const desk = makeDesk();
  desk.reader.failure = new Error('offline');
  const overview = await desk.controller.overview();
  assert.deepEqual([overview.commit, overview.signInAvailable], ['', false]);
});

test('catalog and skillMarkdown come from the fetched Library; an unknown name names itself', async () => {
  const { controller, reader } = makeDesk();
  assert.deepEqual((await controller.catalog()).map((row) => row.name), ['tdd', 'safe-shell', 'fix-flaky']);
  assert.deepEqual((await controller.catalog('domain')).map((row) => row.name), ['fix-flaky']);
  assert.equal(await controller.skillMarkdown('tdd'), reader.markdown);
  await assert.rejects(controller.skillMarkdown('nope'), /No Skill named "nope"/);
});

test('skillFolderUrl is the Skill folder as a file URL ending in a slash', async () => {
  const { controller } = makeDesk();
  assert.match(await controller.skillFolderUrl('tdd'), /^file:\/\/\/.*\/library\/skills\/core\/tdd\/$/);
  await assert.rejects(controller.skillFolderUrl('nope'), /No Skill named "nope"/);
});

test('install delegates to the machine and writes a history entry; mandatory and revoked are refused', async () => {
  const desk = makeDesk();
  await desk.controller.install('tdd');
  assert.deepEqual(desk.machine.installed, ['tdd']);
  assert.equal((await desk.controller.activity())[0]?.kind, 'installed');
  await assert.rejects(desk.controller.install('safe-shell'), /part of the Mandatory Set/);
});

test('install refuses a revoked Skill with the reason and does not touch the machine', async () => {
  const desk = makeDesk();
  desk.reader.snapshot = snapshotFixture({ settings: settingsFixture({ revoked: [{ name: 'tdd', reason: 'leaks tokens' }] }) });
  await assert.rejects(desk.controller.install('tdd'), /revoked.*leaks tokens/);
  assert.deepEqual(desk.machine.installed, []);
});

test('remove delegates for a copy and refuses a mandatory Item with a sentence', async () => {
  const desk = makeDesk();
  desk.machine.lock = { version: 1, installations: [installationFixture()] };
  await desk.controller.remove('tdd');
  assert.deepEqual(desk.machine.removed, ['tdd']);
  await assert.rejects(desk.controller.remove('safe-shell'), /"safe-shell" is part of the Mandatory Set; it cannot be removed here\./);
  assert.deepEqual(desk.machine.removed, ['tdd']);
});

test('syncNow runs a Sync, writes its entries and updates the last Sync time', async () => {
  const desk = makeDesk();
  desk.sync.script.push({ changes: [changeFixture()] });
  await desk.controller.syncNow();
  assert.equal(desk.sync.runs, 1);
  assert.equal(desk.controller.lastSyncAt(), '2026-03-01T10:00:00.000Z');
  assert.equal((await desk.controller.activity())[0]?.name, 'safe-shell');
  assert.equal(desk.notifier.shown.length, 1);
});

test('activity is newest first', async () => {
  const desk = makeDesk();
  await desk.controller.install('tdd');
  await desk.controller.install('fix-flaky');
  assert.deepEqual((await desk.controller.activity()).map((entry) => entry.detail), ['Installed fix-flaky from the catalogue.', 'Installed tdd from the catalogue.']);
});

test('beginSignIn returns the code, pushes signed-in and signOut pushes signed-out; no token reaches the interface', async () => {
  const desk = makeDesk();
  const pushes: DeskPush[] = [];
  desk.controller.onPush((push) => pushes.push(push));
  const shown = await desk.controller.beginSignIn();
  await settle();
  assert.deepEqual(Object.keys(shown).sort(), ['expiresAt', 'userCode', 'verificationUrl']);
  assert.equal(pushes.some((push) => push.kind === 'signed-in'), true);
  assert.equal(JSON.stringify(pushes).includes('gho_'), false);
  await desk.controller.signOut();
  assert.equal(pushes.at(-1)?.kind, 'signed-out');
  assert.equal(desk.vault.token, null);
});

test('beginSignIn without a client id says where to set it', async () => {
  const desk = makeDesk();
  desk.reader.snapshot = snapshotFixture({ settings: settingsFixture({ githubClientId: null }) });
  await assert.rejects(desk.controller.beginSignIn(), /sets no githubClientId in shelf\.yml/);
});

test('pullRequests and approve need a signed-in person', async () => {
  const desk = makeDesk();
  await assert.rejects(desk.controller.pullRequests(), /not signed in/);
  await assert.rejects(desk.controller.approve(7), /Cannot approve pull request #7: not signed in/);
  const user = await signedIn();
  user.github.pulls = [pullRequestFixture()];
  assert.equal((await user.controller.pullRequests()).length, 1);
  await user.controller.approve(7);
  assert.deepEqual(user.github.approved, [7]);
});

test('propose: an Owner may retire, a stranger may not, a Maintainer may', async () => {
  const owner = await signedIn(false, '@ana');
  const pr = await owner.controller.propose({ kind: 'retire', name: 'tdd' });
  assert.equal(pr.title, 'retire tdd');
  assert.equal(owner.github.proposals[0]?.skill.name, 'tdd');
  const stranger = await signedIn(false, '@zed');
  await assert.rejects(stranger.controller.propose({ kind: 'retire', name: 'tdd' }), /@zed may not retire/);
  assert.equal(stranger.github.proposals.length, 0);
  const maintainer = await signedIn(true, '@mo');
  await maintainer.controller.propose({ kind: 'revoke', name: 'tdd', reason: 'leaks' });
  assert.equal(maintainer.github.proposals.length, 1);
});

test('propose while signed out is refused before GitHub is called', async () => {
  const desk = makeDesk();
  await assert.rejects(desk.controller.propose({ kind: 'promote', name: 'tdd' }), /not signed in/);
  assert.equal(desk.github.proposals.length, 0);
});

test('propose edit runs the Check first and rejects with the violations', async () => {
  const desk = await signedIn();
  await assert.rejects(desk.controller.propose({ kind: 'edit', name: 'tdd', skillMarkdown: 'no front matter' }), (error: unknown) => error instanceof CheckFailedError && error.violations[0]?.rule === 'front-matter');
  assert.equal(desk.github.proposals.length, 0);
  await desk.controller.propose({ kind: 'edit', name: 'tdd', skillMarkdown: '---\nname: tdd\ndescription: ok\n---\nbody' });
  assert.equal(desk.github.proposals.length, 1);
});

test('propose refuses a move that does not fit the Tier', async () => {
  const desk = await signedIn(true, '@mo');
  await assert.rejects(desk.controller.propose({ kind: 'promote', name: 'safe-shell' }), /already Always-on/);
  await assert.rejects(desk.controller.propose({ kind: 'demote', name: 'tdd', area: null }), /without an Area/);
});

test('start at login is off by default, persisted when set and applied through the login item', () => {
  const desk = makeDesk();
  assert.equal(desk.controller.startAtLogin(), false);
  desk.controller.setStartAtLogin(true);
  assert.equal(desk.controller.startAtLogin(), true);
  assert.deepEqual(desk.loginItem.calls, [true]);
});

test('onPush returns a function that unregisters', async () => {
  const desk = makeDesk();
  const seen: DeskPush[] = [];
  const stop = desk.controller.onPush((push) => seen.push(push));
  await desk.controller.install('tdd');
  const before = seen.length;
  stop();
  await desk.controller.install('fix-flaky');
  assert.ok(before > 0);
  assert.equal(seen.length, before);
});

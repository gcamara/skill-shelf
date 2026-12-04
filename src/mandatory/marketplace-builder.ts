import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CatalogSkill } from '../contracts.ts';
import type { GitRunner } from '../library/git-runner.ts';

export const MARKETPLACE_NAME = 'skill-shelf';
export const PLUGIN_NAME = 'mandatory';
const PLUGIN_DESCRIPTION = 'The Always-on Skills of the shared Library, delivered by skill-shelf.';
const VERSION_LENGTH = 12;

// Passed per command so the machine's own git identity and line-ending setup never leak into the build.
const GIT_IDENTITY = ['-c', 'user.name=skill-shelf', '-c', 'user.email=skill-shelf@localhost', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false'];

/** `<shelfHome>/mandatory`: the folder both Tools register as a marketplace. */
export function marketplaceRootOf(shelfHome: string): string {
  return join(shelfHome, 'mandatory');
}

/**
 * Rebuilds the marketplace folder from scratch with one plugin holding the given Skills, then
 * records the result as one git commit (none when nothing changed). The Tool that names the
 * plugin version after the git commit needs the folder to be a git repository.
 *
 * @example buildMarketplace(root, [alpha, beta], 'c0ffee1234567890', new ProcessGitRunner())
 */
export function buildMarketplace(root: string, skills: CatalogSkill[], libraryCommit: string, git: GitRunner): void {
  const pluginRoot = join(root, 'plugins', PLUGIN_NAME);
  // Rebuilt from nothing so a Skill that left the set cannot linger in the folder.
  rmSync(join(root, '.claude-plugin'), { recursive: true, force: true });
  rmSync(join(root, 'plugins'), { recursive: true, force: true });
  mkdirSync(join(root, '.claude-plugin'), { recursive: true });
  mkdirSync(join(pluginRoot, '.claude-plugin'), { recursive: true });
  writeJson(join(root, '.claude-plugin', 'marketplace.json'), marketplaceManifest());
  writeJson(join(pluginRoot, '.claude-plugin', 'plugin.json'), pluginManifest());
  // Codex reads the manifest at the plugin root and wants the version there.
  writeJson(join(pluginRoot, 'plugin.json'), { ...pluginManifest(), version: libraryCommit.slice(0, VERSION_LENGTH) });
  for (const skill of skills) cpSync(skill.absolutePath, join(pluginRoot, 'skills', skill.name), { recursive: true });
  commitIfChanged(root, libraryCommit, git);
}

function marketplaceManifest(): object {
  return {
    name: MARKETPLACE_NAME,
    owner: { name: 'skill-shelf' },
    plugins: [{ name: PLUGIN_NAME, source: `./plugins/${PLUGIN_NAME}`, description: PLUGIN_DESCRIPTION }],
  };
}

function pluginManifest(): { name: string; description: string } {
  return { name: PLUGIN_NAME, description: PLUGIN_DESCRIPTION };
}

function writeJson(file: string, value: object): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function commitIfChanged(root: string, libraryCommit: string, git: GitRunner): void {
  if (!existsSync(join(root, '.git'))) git.run(['init', '-q'], root);
  git.run([...GIT_IDENTITY, 'add', '-A'], root);
  if (git.run(['status', '--porcelain'], root) === '') return;
  git.run([...GIT_IDENTITY, 'commit', '-q', '-m', `Mandatory Set at ${libraryCommit.slice(0, VERSION_LENGTH)}`], root);
}

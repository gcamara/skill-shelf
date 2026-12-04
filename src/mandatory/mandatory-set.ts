import type { CatalogSkill, MandatorySyncResult, PluginHost, ToolId } from '../contracts.ts';
import { ProcessGitRunner } from '../library/git-runner.ts';
import type { GitRunner } from '../library/git-runner.ts';
import { buildMarketplace, marketplaceRootOf } from './marketplace-builder.ts';
import { readMandatoryState, writeMandatoryState } from './mandatory-state.ts';
import type { MandatoryState } from './mandatory-state.ts';

export interface MandatorySyncRequest {
  /** Every installable Skill of the Library; the Always-on ones are picked here. */
  skills: CatalogSkill[];
  /** Names revoked in the Library's settings; never part of the set. */
  revokedNames: string[];
  commit: string;
  /** `~/.skill-shelf` on this machine. The marketplace is built under `<shelfHome>/mandatory`. */
  shelfHome: string;
  hosts: PluginHost[];
  /** Runs git for the marketplace repository; the real git when absent. */
  git?: GitRunner;
}

/**
 * The Skills that make up the Mandatory Set: Always-on and not revoked, by name.
 *
 * @example mandatoryMembers(skills, ['leaky']).map((skill) => skill.name) // ['alpha', 'beta']
 */
export function mandatoryMembers(skills: CatalogSkill[], revokedNames: string[]): CatalogSkill[] {
  return skills
    .filter((skill) => skill.tier === 'always-on' && !revokedNames.includes(skill.name))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Rebuilds the local marketplace from the Always-on Skills and has every
 * available Tool take it. Returns what changed per Tool since the last run.
 *
 * @example const results = await syncMandatorySet({ skills, revokedNames: [], commit, shelfHome, hosts })
 */
export async function syncMandatorySet(request: MandatorySyncRequest): Promise<MandatorySyncResult[]> {
  const members = mandatoryMembers(request.skills, request.revokedNames);
  const hosts = await availableHosts(request.hosts);
  // No Tool to give it to means no reason to touch the disk.
  if (members.length > 0 && hosts.length > 0) buildMarketplace(marketplaceRootOf(request.shelfHome), members, request.commit, request.git ?? new ProcessGitRunner());
  const results: MandatorySyncResult[] = [];
  for (const host of hosts) {
    const result = await deliver(request, host, members);
    if (result !== null) results.push(result);
  }
  return results;
}

async function availableHosts(hosts: PluginHost[]): Promise<PluginHost[]> {
  const available: PluginHost[] = [];
  for (const host of hosts) {
    if (await host.isAvailable()) available.push(host);
  }
  return available;
}

async function deliver(request: MandatorySyncRequest, host: PluginHost, members: CatalogSkill[]): Promise<MandatorySyncResult | null> {
  const state = readMandatoryState(request.shelfHome);
  const before = state[host.tool];
  if (members.length === 0) return withdraw(request.shelfHome, host, state, before);
  await host.install(marketplaceRootOf(request.shelfHome));
  const after = Object.fromEntries(members.map((skill) => [skill.name, skill.revision]));
  // Recorded only now: a failed install must leave the old record, so the next run reports the change again.
  writeMandatoryState(request.shelfHome, { ...state, [host.tool]: after });
  return diffResult(host.tool, before ?? {}, after);
}

// An empty set uninstalls the plugin; a Tool that never had it has nothing to withdraw.
async function withdraw(shelfHome: string, host: PluginHost, state: MandatoryState, before: Record<string, string> | undefined): Promise<MandatorySyncResult | null> {
  if (before === undefined) return null;
  await host.uninstall();
  const { [host.tool]: _gone, ...rest } = state;
  writeMandatoryState(shelfHome, rest);
  return diffResult(host.tool, before, {});
}

function diffResult(tool: ToolId, before: Record<string, string>, after: Record<string, string>): MandatorySyncResult {
  const names = Object.keys(after);
  return {
    tool,
    current: names,
    added: names.filter((name) => !(name in before)),
    removed: Object.keys(before).filter((name) => !(name in after)),
    updated: names.filter((name) => name in before && before[name] !== after[name]),
  };
}

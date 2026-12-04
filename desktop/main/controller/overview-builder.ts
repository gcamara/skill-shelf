import type { DeskOverview, SignedInPerson, ToolStatus } from '../../shared/desktop-bridge.ts';
import type { LibrarySnapshot, ToolDescriptor } from '../ports.ts';

export interface OverviewInput {
  libraryUrl: string;
  snapshot: LibrarySnapshot | null;
  tools: ToolDescriptor[];
  relay: DeskOverview['relay'];
  lastSyncAt: string | null;
  person: SignedInPerson | null;
}

/**
 * The header of the app: Library, commit, Relay, last Sync, Tools and person.
 * Without a snapshot (offline at start) the commit is empty and sign-in is
 * unavailable, because the client id lives in the Library.
 *
 * @example buildOverview(input).tools[0]?.mandatory // ['tdd']
 */
export function buildOverview(input: OverviewInput): DeskOverview {
  return {
    libraryUrl: input.libraryUrl,
    commit: input.snapshot?.commit ?? '',
    relay: input.relay,
    lastSyncAt: input.lastSyncAt,
    tools: input.tools.map((tool) => toolStatus(tool, input.snapshot)),
    person: input.person,
    signInAvailable: (input.snapshot?.settings.githubClientId ?? null) !== null,
  };
}

// A detected Tool holds the whole Mandatory Set after a Sync; an undetected one holds nothing.
function toolStatus(tool: ToolDescriptor, snapshot: LibrarySnapshot | null): ToolStatus {
  return { tool: tool.tool, label: tool.label, detected: tool.detected, mandatory: tool.detected ? mandatoryNames(snapshot) : [] };
}

/**
 * Always-on Skill names that are not revoked.
 *
 * @example mandatoryNames(snapshot) // ['safe-shell']
 */
export function mandatoryNames(snapshot: LibrarySnapshot | null): string[] {
  if (snapshot === null) return [];
  const revoked = new Set(snapshot.settings.revoked.map((item) => item.name));
  return snapshot.skills.filter((skill) => skill.tier === 'always-on' && !revoked.has(skill.name)).map((skill) => skill.name);
}

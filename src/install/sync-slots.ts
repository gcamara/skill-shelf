import { join } from 'node:path';
import type { AgentTarget, CatalogSkill, InstallLock, Scope, SyncSlot } from '../contracts.ts';
import { findInstallation } from './install-lock.ts';
import { folderStateOf } from './folder-state.ts';

export interface SyncSlotInput {
  catalog: CatalogSkill[];
  lock: InstallLock;
  targets: AgentTarget[];
  scope: Scope;
  projectRoot: string;
  /** Names the Library revoked; their slots are marked so the planner removes the copies. */
  revokedNames: string[];
}

/**
 * Collects every Skill x Tool slot Sync must judge: whatever the lockfile
 * tracks for the given targets. Always-on Skills are not copied, so they have no slot.
 *
 * @example planSync(buildSyncSlots({ catalog, lock, targets, scope: 'user', projectRoot }))
 */
export function buildSyncSlots(input: SyncSlotInput): SyncSlot[] {
  const slots: SyncSlot[] = [];
  for (const target of input.targets) {
    for (const name of namesFor(input, target)) {
      slots.push(buildSlot(input, target, name));
    }
  }
  return slots;
}

function namesFor(input: SyncSlotInput, target: AgentTarget): string[] {
  const names = input.lock.installations.filter((entry) => entry.tool === target.tool).map((entry) => entry.name);
  return [...new Set(names)];
}

function buildSlot(input: SyncSlotInput, target: AgentTarget, name: string): SyncSlot {
  const installation = findInstallation(input.lock, name, target.tool);
  const folder = join(target.skillsDirectory(input.scope, input.projectRoot), name);
  return {
    name,
    tool: target.tool,
    catalog: input.catalog.find((skill) => skill.name === name) ?? null,
    installation,
    folder: folderStateOf(folder, installation),
    revoked: input.revokedNames.includes(name),
  };
}

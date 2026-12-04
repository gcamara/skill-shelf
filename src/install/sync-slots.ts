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
}

/**
 * Collects every Skill x Tool slot Sync must judge: Always-on Skills plus
 * whatever the lockfile already tracks for the given targets.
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
  const names = new Set<string>();
  for (const skill of input.catalog) {
    if (skill.tier === 'always-on') names.add(skill.name);
  }
  for (const entry of input.lock.installations) {
    if (entry.tool === target.tool) names.add(entry.name);
  }
  return [...names];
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
  };
}

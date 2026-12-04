import type { CatalogSkill, Installation, SyncAction, SyncSlot } from '../contracts.ts';

/**
 * Decides what Sync does for each slot: one action or none. Pure, so every row
 * of the Sync table is testable without a filesystem.
 *
 * @example planSync([slot]) // [{ kind: 'update', name, tool, skill }]
 */
export function planSync(slots: SyncSlot[]): SyncAction[] {
  const actions: SyncAction[] = [];
  for (const slot of slots) {
    const action = planSlot(slot);
    if (action !== null) actions.push(action);
  }
  return actions;
}

function planSlot(slot: SyncSlot): SyncAction | null {
  const { catalog, installation } = slot;
  if (catalog === null) return installation ? { kind: 'report-retired', name: slot.name, tool: slot.tool } : null;
  if (installation === null) return planUninstalled(slot, catalog);
  return planInstalled(slot, catalog, installation);
}

function planUninstalled(slot: SyncSlot, catalog: CatalogSkill): SyncAction | null {
  if (catalog.tier !== 'always-on') return null;
  if (slot.folder === 'missing') return { kind: 'install', name: slot.name, tool: slot.tool, skill: catalog };
  if (slot.folder === 'foreign') return { kind: 'skip-foreign', name: slot.name, tool: slot.tool };
  return null;
}

function planInstalled(slot: SyncSlot, catalog: CatalogSkill, installation: Installation): SyncAction | null {
  const base = { name: slot.name, tool: slot.tool };
  // The user deleted the folder; restoring it is not a Local Edit question.
  if (slot.folder === 'missing') return { kind: 'install', ...base, skill: catalog };
  if (catalog.revision !== installation.revision) {
    if (slot.folder === 'edited') return { kind: 'skip-local-edit', ...base };
    return { kind: 'update', ...base, skill: catalog };
  }
  const moved = catalog.tier !== installation.tier || catalog.area !== installation.area;
  return moved ? { kind: 'retier', ...base, skill: catalog } : null;
}

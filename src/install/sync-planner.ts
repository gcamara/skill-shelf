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
  if (slot.revoked === true) return planRevoked(slot);
  // Always-on Skills are no longer copied here: the Mandatory Set plugin delivers them,
  // so a Skill that was never installed by copy has nothing to do in this table.
  if (installation === null) return null;
  if (catalog === null) return { kind: 'report-retired', name: slot.name, tool: slot.tool };
  return planInstalled(slot, catalog, installation);
}

// A Revocation removes only what skill-shelf installed. A Foreign Skill of a
// revoked name has no lockfile entry, so it is never touched. A missing folder
// still yields an action because the lockfile entry has to go.
function planRevoked(slot: SyncSlot): SyncAction | null {
  if (slot.installation === null) return null;
  return { kind: 'remove-revoked', name: slot.name, tool: slot.tool, backup: slot.folder === 'edited' };
}

function planInstalled(slot: SyncSlot, catalog: CatalogSkill, installation: Installation): SyncAction | null {
  const base = { name: slot.name, tool: slot.tool };
  // The user deleted the folder; restoring it is not a Local Edit question.
  if (slot.folder === 'missing') return { kind: 'install', ...base, skill: catalog };
  if (catalog.revision !== installation.revision) {
    if (slot.folder === 'edited') return { kind: 'skip-local-edit', ...base };
    return { kind: 'update', ...base, skill: catalog };
  }
  // A copy whose Skill moved INTO Always-on is only retiered, not removed: the plugin and the
  // copy may coexist until the person runs "remove". Deleting a copy they may have edited is
  // not Sync's call.
  const moved = catalog.tier !== installation.tier || catalog.area !== installation.area;
  return moved ? { kind: 'retier', ...base, skill: catalog } : null;
}

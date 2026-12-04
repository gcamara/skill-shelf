export interface TrayMenuItem {
  label?: string;
  type?: 'normal' | 'separator' | 'checkbox';
  checked?: boolean;
  enabled?: boolean;
  click?: () => void;
}

export interface TrayActions {
  open(): void;
  syncNow(): void;
  setStartAtLogin(enabled: boolean): void;
  quit(): void;
}

export interface TrayState {
  lastSyncAt: string | null;
  startAtLogin: boolean;
}

/**
 * The tray menu as plain data: Open, Sync now, last Sync time, start at
 * login, Quit. The Electron wrapper turns it into a native menu.
 *
 * @example buildTrayMenu(state, actions)[0]?.label // 'Open skill-shelf'
 */
export function buildTrayMenu(state: TrayState, actions: TrayActions): TrayMenuItem[] {
  return [
    { label: 'Open skill-shelf', click: actions.open },
    { label: 'Sync now', click: actions.syncNow },
    { label: describeLastSync(state.lastSyncAt), enabled: false },
    { type: 'separator' },
    { label: 'Start at login', type: 'checkbox', checked: state.startAtLogin, click: () => actions.setStartAtLogin(!state.startAtLogin) },
    { type: 'separator' },
    { label: 'Quit', click: actions.quit },
  ];
}

/**
 * @example describeLastSync(null) // 'Not synced yet'
 */
export function describeLastSync(lastSyncAt: string | null): string {
  return lastSyncAt === null ? 'Not synced yet' : `Last sync: ${lastSyncAt.slice(0, 16).replace('T', ' ')} UTC`;
}

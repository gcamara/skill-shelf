import { Menu, Tray, nativeImage } from 'electron';
import type { MenuItemConstructorOptions } from 'electron';
import { buildTrayMenu } from './tray-menu.ts';
import type { TrayActions, TrayState } from './tray-menu.ts';

/**
 * The tray icon and its menu. `refresh` rebuilds the menu from current state,
 * because a native menu is a snapshot.
 *
 * @example const tray = new TrayShell(iconPath, actions, () => state); tray.refresh()
 */
export class TrayShell {
  private readonly tray: Tray;
  private readonly actions: TrayActions;
  private readonly readState: () => TrayState;

  constructor(iconPath: string, actions: TrayActions, readState: () => TrayState) {
    this.tray = new Tray(nativeImage.createFromPath(iconPath));
    this.tray.setToolTip('skill-shelf');
    this.actions = actions;
    this.readState = readState;
    this.tray.on('click', actions.open);
    this.refresh();
  }

  refresh(): void {
    const items = buildTrayMenu(this.readState(), this.actions).map((item) => item as MenuItemConstructorOptions);
    this.tray.setContextMenu(Menu.buildFromTemplate(items));
  }
}

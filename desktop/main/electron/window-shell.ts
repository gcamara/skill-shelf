import { BrowserWindow, shell } from 'electron';
import { pathToFileURL } from 'node:url';
import { isExternalHttpsLink, isOwnPage } from './link-policy.ts';

export interface WindowPaths {
  page: string;
  preload: string;
}

/**
 * The one window: locked down (isolation on, no Node, sandboxed), hidden until
 * asked for, hiding instead of closing so the app stays in the tray.
 *
 * @example const window = createMainWindow({ page, preload }, () => quitting)
 */
export function createMainWindow(paths: WindowPaths, isQuitting: () => boolean): BrowserWindow {
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    show: false,
    webPreferences: { preload: paths.preload, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const ownUrl = pathToFileURL(paths.page).toString();
  guardNavigation(window, ownUrl);
  hideInsteadOfClose(window, isQuitting);
  void window.loadFile(paths.page);
  return window;
}

function guardNavigation(window: BrowserWindow, ownUrl: string): void {
  window.webContents.on('will-navigate', (event, url) => {
    if (isOwnPage(url, ownUrl)) return;
    event.preventDefault();
    openExternally(url);
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternally(url);
    return { action: 'deny' };
  });
}

function openExternally(url: string): void {
  if (isExternalHttpsLink(url)) void shell.openExternal(url);
}

function hideInsteadOfClose(window: BrowserWindow, isQuitting: () => boolean): void {
  window.on('close', (event) => {
    if (isQuitting()) return;
    event.preventDefault();
    window.hide();
  });
}

/**
 * @example showWindow(window)
 */
export function showWindow(window: BrowserWindow): void {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

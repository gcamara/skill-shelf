import { app, ipcMain } from 'electron';
import type { BrowserWindow } from 'electron';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRealPorts, buildSetupDesk } from './compose-real.ts';
import { composeDesk } from './compose.ts';
import type { DeskComposition } from './compose.ts';
import { ElectronLoginItem, ElectronNotifier, ElectronSecretCipher } from './electron/electron-adapters.ts';
import { forwardPushes, registerBridge } from './electron/ipc-registration.ts';
import { TrayShell } from './electron/tray-shell.ts';
import { createMainWindow, showWindow } from './electron/window-shell.ts';
import { widenPathOfThisProcess } from './machine-path.ts';
import { runSmoke } from './smoke.ts';

const SMOKE_DEADLINE_MS = 5000;

async function startApp(): Promise<void> {
  const desk = composeDesk(buildRealPorts(process.env, { notifier: new ElectronNotifier(), loginItem: new ElectronLoginItem(), cipher: new ElectronSecretCipher() }));
  const here = dirname(fileURLToPath(import.meta.url));
  const state = { quitting: false };
  const window = createMainWindow({ page: interfacePage(here), preload: join(here, 'preload.cjs') }, () => state.quitting);
  wireIpc(desk, window);
  wireTray(desk, window, join(here, 'tray-icon.png'), state);
  if (!process.argv.includes('--hidden')) window.once('ready-to-show', () => showWindow(window));
  app.on('second-instance', () => showWindow(window));
  await desk.runtime.start();
}

/** The built interface, or the placeholder page when `npm run build:ui` has not been run. */
function interfacePage(here: string): string {
  const built = join(here, 'ui', 'index.html');
  return existsSync(built) ? built : join(here, 'placeholder.html');
}

function wireIpc(desk: DeskComposition, window: BrowserWindow): void {
  registerBridge({ handle: (channel, handler) => ipcMain.handle(channel, (_event, ...args: unknown[]) => handler(...args)) }, desk.controller, buildSetupDesk(process.env, restartApp));
  forwardPushes(desk.controller, (channel, push) => {
    if (!window.isDestroyed()) window.webContents.send(channel, push);
  });
}

/**
 * A portable build runs from a folder its launcher deletes on exit, so the restart has to go
 * through the launcher itself, whose path electron-builder leaves in this variable.
 */
function restartApp(): void {
  const launcher = process.env['PORTABLE_EXECUTABLE_FILE'];
  app.relaunch(launcher === undefined ? {} : { execPath: launcher });
  app.quit();
}

function wireTray(desk: DeskComposition, window: BrowserWindow, iconPath: string, state: { quitting: boolean }): void {
  const { controller } = desk;
  const tray = new TrayShell(
    iconPath,
    {
      open: () => showWindow(window),
      syncNow: () => void controller.syncNow(),
      setStartAtLogin: (enabled) => {
        controller.setStartAtLogin(enabled);
        tray.refresh();
      },
      quit: () => app.quit(),
    },
    () => ({ lastSyncAt: controller.lastSyncAt(), startAtLogin: controller.startAtLogin() }),
  );
  controller.onPush(() => tray.refresh());
  app.on('before-quit', () => {
    state.quitting = true;
    desk.runtime.stop();
  });
}

/**
 * Before anything starts a program: find the Tools a Finder-launched app cannot see, and keep
 * git from stopping to ask for a password in a window nobody can type into (a private or
 * misspelt Library then fails with a message instead of hanging the app).
 */
function prepareEnvironment(): void {
  widenPathOfThisProcess(process.env, process.platform, homedir());
  process.env['GIT_TERMINAL_PROMPT'] = '0';
  process.env['GCM_INTERACTIVE'] = 'never';
}

async function main(): Promise<void> {
  prepareEnvironment();
  if (process.argv.includes('--smoke')) {
    setTimeout(() => app.exit(1), SMOKE_DEADLINE_MS).unref();
    await runSmoke(process.env, (line) => console.log(line));
    app.quit();
    return;
  }
  if (!app.requestSingleInstanceLock()) return app.quit();
  await app.whenReady();
  // Closing the window hides it; the app lives in the tray until Quit.
  app.on('window-all-closed', () => undefined);
  await startApp();
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({ level: 'error', event: 'startup-failed', reason: error instanceof Error ? error.message : String(error) }));
  app.exit(1);
});

import { Notification, app, safeStorage } from 'electron';
import type { LoginItemControl, NotificationMessage, Notifier, SecretCipher } from '../ports.ts';

/** System notifications through Electron; silently a no-op where the OS has none. */
export class ElectronNotifier implements Notifier {
  show(message: NotificationMessage): void {
    if (!Notification.isSupported()) return;
    new Notification({ title: message.title, body: message.body }).show();
  }
}

/** Start at login through Electron's login-item API. */
export class ElectronLoginItem implements LoginItemControl {
  setEnabled(enabled: boolean): void {
    // --hidden tells main.ts to start in the tray without showing the window.
    // a portable build runs from a folder its launcher deletes on exit; register the launcher itself
    const launcher = process.env['PORTABLE_EXECUTABLE_FILE'];
    app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'], ...(launcher === undefined ? {} : { path: launcher }) });
  }
}

/** OS-level encryption through Electron's safeStorage. */
export class ElectronSecretCipher implements SecretCipher {
  isAvailable(): boolean {
    return safeStorage.isEncryptionAvailable();
  }

  encrypt(plain: string): Uint8Array {
    return safeStorage.encryptString(plain);
  }

  decrypt(encrypted: Uint8Array): string {
    return safeStorage.decryptString(Buffer.from(encrypted));
  }
}

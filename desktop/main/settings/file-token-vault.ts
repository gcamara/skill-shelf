import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { SecretCipher, TokenVault } from '../ports.ts';

/**
 * Keeps the GitHub token encrypted on disk through the OS cipher. When the
 * cipher is unavailable it refuses to save: a token is never written as plain
 * text, and never returned to the interface or logged.
 *
 * @example new FileTokenVault('/home/ana/.skill-shelf/github-token.bin', cipher).save(token)
 */
export class FileTokenVault implements TokenVault {
  private readonly file: string;
  private readonly cipher: SecretCipher;

  constructor(file: string, cipher: SecretCipher) {
    this.file = file;
    this.cipher = cipher;
  }

  load(): string | null {
    if (!existsSync(this.file) || !this.cipher.isAvailable()) return null;
    try {
      return this.cipher.decrypt(readFileSync(this.file));
    } catch {
      // Encrypted under another OS account or key; treated as signed out.
      return null;
    }
  }

  save(token: string): void {
    if (!this.cipher.isAvailable()) {
      throw new Error(`Cannot store the GitHub token at ${this.file}: OS encryption is unavailable; expected a working keychain or credential store.`);
    }
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, this.cipher.encrypt(token), { mode: 0o600 });
  }

  clear(): void {
    rmSync(this.file, { force: true });
  }
}

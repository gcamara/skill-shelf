import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LibrarySettings, RevokedItem } from '../contracts.ts';
import { readYaml } from './yaml-reader.ts';

const SETTINGS_FILE = 'shelf.yml';
const EXPECTED_SHAPE = 'relay: <url>, github: { clientId: <text> }, revoked: [{ name: <text>, reason: <text> }]';

/**
 * Reads `shelf.yml` at the Library root. A missing file means no Relay, no
 * sign-in and nothing revoked.
 *
 * @example readLibrarySettings('/cache/abc').revoked // [{ name: 'leaky', reason: 'prints tokens' }]
 */
export function readLibrarySettings(libraryRoot: string): LibrarySettings {
  const file = join(libraryRoot, SETTINGS_FILE);
  if (!existsSync(file)) return { relayUrl: null, githubClientId: null, revoked: [] };
  const root = readYaml(readFileSync(file, 'utf8')) ?? {};
  if (!isRecord(root)) throw badSetting(file, 'the whole file', root);
  return {
    relayUrl: optionalText(file, 'relay', root.relay),
    githubClientId: optionalText(file, 'github.clientId', githubSection(file, root.github).clientId),
    revoked: revokedItems(file, root.revoked),
  };
}

function githubSection(file: string, value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) throw badSetting(file, 'github', value);
  return value;
}

function revokedItems(file: string, value: unknown): RevokedItem[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw badSetting(file, 'revoked', value);
  return value.map((entry, index) => revokedItem(file, entry, index));
}

function revokedItem(file: string, entry: unknown, index: number): RevokedItem {
  const where = `revoked[${index}]`;
  if (!isRecord(entry)) throw badSetting(file, where, entry);
  const { name, reason } = entry;
  if (typeof name !== 'string' || name.trim() === '') throw badSetting(file, `${where}.name`, name);
  if (typeof reason !== 'string' || reason.trim() === '') throw badSetting(file, `${where}.reason`, reason);
  return { name: name.trim(), reason: reason.trim() };
}

function optionalText(file: string, key: string, value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim() === '') throw badSetting(file, key, value);
  return value.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function badSetting(file: string, key: string, found: unknown): Error {
  return new Error(`${file}: invalid ${key}: found ${JSON.stringify(found)}; expected ${EXPECTED_SHAPE}.`);
}

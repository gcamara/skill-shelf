/**
 * Makes two spellings of the same Library URL compare equal: trims, drops a trailing `/`
 * and `.git`, lower-cases scheme and host. The path keeps its case (it can be case-sensitive).
 * Mirrors src/events/library-url.ts; the Relay ships without the rest of the repository, so
 * the copy is deliberate and relay/test/library-url.test.ts checks they agree.
 *
 * @example normalizeLibraryUrl('https://GitHub.com/acme/lib.git/') // 'https://github.com/acme/lib'
 */
export function normalizeLibraryUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  const match = /^([a-z][a-z0-9+.-]*:\/\/)([^/]*)(.*)$/i.exec(trimmed);
  if (!match) return trimmed;
  return `${(match[1] ?? '').toLowerCase()}${(match[2] ?? '').toLowerCase()}${match[3] ?? ''}`;
}

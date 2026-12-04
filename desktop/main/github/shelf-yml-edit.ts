import { isSeq, parseDocument, stringify } from 'yaml';
import type { RevokedItem } from '../../../src/contracts.ts';

/**
 * Adds one Revocation to the text of `shelf.yml`, keeping its comments and
 * other keys. `null` or blank text means the file does not exist yet.
 *
 * @example addRevocation(null, { name: 'leaky', reason: 'prints tokens' }) // 'revoked:\n  - name: leaky\n    reason: prints tokens\n'
 * @throws Error when the name is already revoked or `revoked` is not a list.
 */
export function addRevocation(text: string | null, item: RevokedItem): string {
  if (text === null || text.trim() === '') return stringify({ revoked: [item] });
  const document = parseDocument(text);
  const revoked = document.get('revoked');
  if (revoked === undefined || revoked === null) {
    document.set('revoked', document.createNode([item]));
    return document.toString();
  }
  if (!isSeq(revoked)) throw new Error(`shelf.yml key "revoked" must be a list of {name, reason}; found ${JSON.stringify(revoked)}.`);
  const listed = (document.toJS() as { revoked?: { name?: unknown }[] }).revoked ?? [];
  const already = listed.some((entry) => entry.name === item.name);
  if (already) throw new Error(`"${item.name}" is already revoked in shelf.yml; expected a name not yet listed.`);
  revoked.add(document.createNode(item));
  return document.toString();
}

import type { PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { MachineChange, NotificationMessage } from '../ports.ts';

const MANDATORY_KINDS: readonly string[] = ['installed', 'updated', 'removed'];

/**
 * True when a change deserves a system notification: it reached this machine
 * through the Mandatory Set, or it is a Revocation. Everything else is history.
 *
 * @example isNotifiable({ kind: 'revoked', name: 'leaky', tool: 'codex', detail: '', mandatory: false }) // true
 */
export function isNotifiable(change: MachineChange): boolean {
  if (change.kind === 'revoked') return true;
  return change.mandatory && MANDATORY_KINDS.includes(change.kind);
}

/**
 * One notification for a whole Sync, or null when nothing in it is notifiable.
 * Several changes collapse into one line so a Sync never raises a burst.
 *
 * @example syncNotification(changes)?.title // '3 mandatory Skills changed'
 */
export function syncNotification(changes: MachineChange[]): NotificationMessage | null {
  const notifiable = changes.filter(isNotifiable);
  const names = [...new Set(notifiable.map((change) => change.name))];
  const [first] = notifiable;
  if (first === undefined) return null;
  if (names.length === 1) return { title: singleTitle(first), body: first.detail };
  const revoked = notifiable.some((change) => change.kind === 'revoked');
  const title = revoked ? `${names.length} Skills changed on this machine` : `${names.length} mandatory Skills changed`;
  return { title, body: names.join(', ') };
}

function singleTitle(change: MachineChange): string {
  if (change.kind === 'revoked') return `${change.name} was revoked`;
  return `Mandatory Skill ${change.kind}: ${change.name}`;
}

/**
 * The notification for pull requests that newly wait on the signed-in person.
 *
 * @example reviewNotification([pr])?.title // 'Review wanted: Promote tdd'
 */
export function reviewNotification(newlyWaiting: PullRequestSummary[]): NotificationMessage | null {
  const [first] = newlyWaiting;
  if (first === undefined) return null;
  if (newlyWaiting.length === 1) return { title: `Review wanted: ${first.title}`, body: `#${first.number} by ${first.author}` };
  return { title: `${newlyWaiting.length} pull requests wait on your review`, body: newlyWaiting.map((pr) => `#${pr.number}`).join(', ') };
}

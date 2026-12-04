/** What Electron puts in front of a message that crossed from the main process. */
const IPC_PREFIX = /^Error invoking remote method '[^']+': (?:Error: )?/;

/**
 * The reason a bridge call failed, as the main process wrote it. Electron wraps it in the
 * name of the channel, which means nothing to the person reading the notice.
 *
 * @example reasonOf(new Error("Error invoking remote method 'skill-shelf:catalog': Error: git was not found")) // 'git was not found'
 */
export function reasonOf(failure: unknown): string {
  const message = failure instanceof Error ? failure.message : String(failure);
  return message.replace(IPC_PREFIX, '');
}

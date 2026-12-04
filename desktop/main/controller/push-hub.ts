import type { DeskPush } from '../../shared/desktop-bridge.ts';

/**
 * Fan-out of pushes from the main process to whoever listens (the window).
 * A listener that throws is skipped, so one broken window cannot stop the rest.
 *
 * @example const stop = hub.subscribe((push) => console.log(push.kind)); hub.emit({ kind: 'signed-out' }); stop()
 */
export class PushHub {
  private readonly listeners = new Set<(push: DeskPush) => void>();

  subscribe(listener: (push: DeskPush) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(push: DeskPush): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(push);
      } catch {
        // A window that is closing can reject a send; the history file has the entry anyway.
      }
    }
  }
}

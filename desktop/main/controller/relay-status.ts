import type { DeskOverview } from '../../shared/desktop-bridge.ts';

/**
 * Whether the app is hearing the Relay. 'none' until a Relay is attached,
 * then 'reconnecting' until the stream reports a connection.
 *
 * @example status.attached(); status.connected(); status.value() // 'connected'
 */
export class RelayStatus {
  private state: DeskOverview['relay'] = 'none';

  value(): DeskOverview['relay'] {
    return this.state;
  }

  attached(): void {
    this.state = 'reconnecting';
  }

  connected(): void {
    this.state = 'connected';
  }

  disconnected(): void {
    if (this.state !== 'none') this.state = 'reconnecting';
  }
}

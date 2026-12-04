import type { LibraryEvent, LibraryEventStream, ToolId } from '../../../src/contracts.ts';
import type { LoginItemControl, Logger, MachineChange, MachineSync, MachineSyncOutcome, NotificationMessage, Notifier, SecretCipher, Sleeper, TimerHandle, Timers, TokenVault } from '../../main/ports.ts';

export class FakeNotifier implements Notifier {
  readonly shown: NotificationMessage[] = [];

  show(message: NotificationMessage): void {
    this.shown.push(message);
  }
}

export class FakeLoginItem implements LoginItemControl {
  readonly calls: boolean[] = [];

  setEnabled(enabled: boolean): void {
    this.calls.push(enabled);
  }
}

/** Timers that only fire when a test calls `tick()`. */
export class ManualTimers implements Timers {
  readonly active: { milliseconds: number; task: () => void; cancelled: boolean }[] = [];

  every(milliseconds: number, task: () => void): TimerHandle {
    const entry = { milliseconds, task, cancelled: false };
    this.active.push(entry);
    return { cancel: () => { entry.cancelled = true; } };
  }

  tick(milliseconds: number): void {
    for (const entry of this.active) if (!entry.cancelled && entry.milliseconds === milliseconds) entry.task();
  }

  liveIntervals(): number[] {
    return this.active.filter((entry) => !entry.cancelled).map((entry) => entry.milliseconds);
  }
}

export class FakeSleeper implements Sleeper {
  readonly slept: number[] = [];
  onSleep: () => void = () => undefined;

  async sleep(milliseconds: number): Promise<void> {
    this.slept.push(milliseconds);
    this.onSleep();
  }
}

export class RecordingLogger implements Logger {
  readonly events: { event: string; fields: Record<string, string | number | boolean> }[] = [];

  warn(event: string, fields: Record<string, string | number | boolean>): void {
    this.events.push({ event, fields });
  }
}

export class MemoryTokenVault implements TokenVault {
  token: string | null;

  constructor(token: string | null = null) {
    this.token = token;
  }

  load(): string | null {
    return this.token;
  }

  save(token: string): void {
    this.token = token;
  }

  clear(): void {
    this.token = null;
  }
}

/** Reversible stand-in for the OS cipher: bytes are the text reversed, so plain text never matches. */
export class FakeSecretCipher implements SecretCipher {
  available: boolean;

  constructor(available = true) {
    this.available = available;
  }

  isAvailable(): boolean {
    return this.available;
  }

  encrypt(plain: string): Uint8Array {
    return Buffer.from([...plain].reverse().join(''), 'utf8');
  }

  decrypt(encrypted: Uint8Array): string {
    return [...Buffer.from(encrypted).toString('utf8')].reverse().join('');
  }
}

/** Runs are scripted: each call takes the next outcome, or throws it when it is an Error. A gate lets a test hold a run open. */
export class FakeMachineSync implements MachineSync {
  runs = 0;
  concurrent = 0;
  maxConcurrent = 0;
  readonly script: (MachineSyncOutcome | Error)[];
  private gate: Promise<void> | null = null;

  constructor(script: (MachineSyncOutcome | Error)[] = []) {
    this.script = script;
  }

  holdNextRun(): () => void {
    let release: () => void = () => undefined;
    this.gate = new Promise<void>((resolve) => { release = resolve; });
    return release;
  }

  async run(): Promise<MachineSyncOutcome> {
    this.runs += 1;
    this.concurrent += 1;
    this.maxConcurrent = Math.max(this.maxConcurrent, this.concurrent);
    const held = this.gate;
    this.gate = null;
    try {
      if (held !== null) await held;
      const next = this.script.shift() ?? { changes: [] };
      if (next instanceof Error) throw next;
      return next;
    } finally {
      this.concurrent -= 1;
    }
  }
}

export function changeFixture(overrides: Partial<MachineChange> = {}): MachineChange {
  return { kind: 'installed', name: 'safe-shell', tool: 'claude-code' as ToolId, detail: 'safe-shell was added to the Mandatory Set.', mandatory: true, ...overrides };
}

/** A stream the test drives by hand. */
export class FakeEventStream implements LibraryEventStream {
  closed = false;
  listener: { onEvent(event: LibraryEvent): void; onConnected(): void; onDisconnected(): void } | null = null;

  subscribe(listener: { onEvent(event: LibraryEvent): void; onConnected(): void; onDisconnected(): void }): { close(): void } {
    this.listener = listener;
    return { close: () => { this.closed = true; } };
  }
}

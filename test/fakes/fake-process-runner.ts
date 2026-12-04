import type { ProcessRunner } from '../../src/contracts.ts';

export interface ScriptedOutcome {
  /** Matches when the full command line (program and arguments joined by spaces) contains this text. */
  when: string;
  exitCode: number;
  stdout?: string;
  stderr?: string;
}

/** Records every command line; answers with the first scripted outcome that matches, else success with no output. */
export class FakeProcessRunner implements ProcessRunner {
  lines: string[] = [];
  private readonly script: ScriptedOutcome[];

  constructor(script: ScriptedOutcome[] = []) {
    this.script = script;
  }

  async run(command: string, args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }> {
    const line = [command, ...args].join(' ');
    this.lines.push(line);
    const match = this.script.find((outcome) => line.includes(outcome.when));
    if (!match) return { exitCode: 0, stdout: '', stderr: '' };
    return { exitCode: match.exitCode, stdout: match.stdout ?? '', stderr: match.stderr ?? '' };
  }
}

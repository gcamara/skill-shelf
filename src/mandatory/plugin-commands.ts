import type { ProcessRunner, ToolId } from '../contracts.ts';

/**
 * Runs one command of a Tool and throws when it fails, naming the Tool, the command
 * and what the Tool printed on stderr.
 *
 * @example await runChecked(runner, 'codex', ['plugin', 'add', 'mandatory@skill-shelf'])
 */
export async function runChecked(runner: ProcessRunner, tool: ToolId, args: string[]): Promise<string> {
  const outcome = await runner.run(programOf(tool), args);
  if (outcome.exitCode === 0) return outcome.stdout;
  throw failureOf(tool, args, outcome);
}

/**
 * Like runChecked, but a failure whose output matches `harmless` counts as success: the Tool
 * says "already added" or "not found" for the state the caller wanted anyway.
 *
 * @example await runTolerating(runner, 'codex', ['plugin', 'marketplace', 'add', root], /already/i)
 */
export async function runTolerating(runner: ProcessRunner, tool: ToolId, args: string[], harmless: RegExp): Promise<void> {
  const outcome = await runner.run(programOf(tool), args);
  if (outcome.exitCode === 0 || harmless.test(`${outcome.stderr}\n${outcome.stdout}`)) return;
  throw failureOf(tool, args, outcome);
}

/**
 * True when `<program> --version` runs and exits 0.
 *
 * @example await isProgramAvailable(runner, 'claude-code') // true
 */
export async function isProgramAvailable(runner: ProcessRunner, tool: ToolId): Promise<boolean> {
  const outcome = await runner.run(programOf(tool), ['--version']);
  return outcome.exitCode === 0;
}

/**
 * The command line program of a Tool.
 *
 * @example programOf('claude-code') // 'claude'
 */
export function programOf(tool: ToolId): string {
  return tool === 'claude-code' ? 'claude' : 'codex';
}

export const ALREADY_PRESENT = /already/i;
export const NOT_PRESENT = /not (found|installed|configured|added)|no such|unknown|does not exist|not exist/i;

function failureOf(tool: ToolId, args: string[], outcome: { exitCode: number; stdout: string; stderr: string }): Error {
  const detail = outcome.stderr.trim() || outcome.stdout.trim();
  return new Error(`${tool}: "${programOf(tool)} ${args.join(' ')}" exited with code ${outcome.exitCode}: ${detail}`);
}

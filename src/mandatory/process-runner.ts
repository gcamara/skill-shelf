import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import type { ProcessRunner } from '../contracts.ts';

const TIMEOUT_MS = 5 * 60 * 1000;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const NOT_FOUND_EXIT_CODE = 127;
// Order matters: a real executable wins over a shim of the same name.
const WINDOWS_EXTENSIONS = ['.exe', '.com', '.cmd', '.bat'];

interface Invocation {
  file: string;
  args: string[];
  verbatim: boolean;
}

/**
 * Finds the file a command name stands for on Windows, where `claude` or `codex` may be a real
 * executable or an npm `.cmd` shim. Returns null when no PATH folder holds one.
 *
 * @example resolveWindowsCommand('codex', 'C:\\nvm4w\\nodejs;C:\\Tools') // 'C:\\Tools\\codex.exe'
 */
export function resolveWindowsCommand(command: string, pathValue: string): string | null {
  for (const extension of WINDOWS_EXTENSIONS) {
    for (const folder of pathValue.split(delimiter).filter((entry) => entry !== '')) {
      const candidate = join(folder, `${command}${extension}`);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * Builds what to start for a command: the program itself, or `cmd.exe` around a `.cmd` shim,
 * because Node refuses to start a batch file directly.
 *
 * @example invocationFor('codex', ['--version'], 'win32', 'C:\\Tools') // { file: 'C:\\Tools\\codex.exe', args: ['--version'], verbatim: false }
 */
export function invocationFor(command: string, args: string[], platform: string, pathValue: string): Invocation {
  if (platform !== 'win32') return { file: command, args, verbatim: false };
  const resolved = resolveWindowsCommand(command, pathValue) ?? command;
  if (!/\.(cmd|bat)$/i.test(resolved)) return { file: resolved, args, verbatim: false };
  const line = [resolved, ...args].map(quoteForCmd).join(' ');
  return { file: 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], verbatim: true };
}

function quoteForCmd(value: string): string {
  if (/["%^&|<>]/.test(value)) {
    throw new Error(`Refusing to pass ${JSON.stringify(value)} through cmd.exe; expected no quote, percent or shell characters.`);
  }
  return `"${value}"`;
}

/**
 * Runs a program with execFile (never a shell line) and reports its exit code and output.
 * A program that cannot be started is reported as exit code 127 with the reason in stderr,
 * so callers handle "not installed" and "failed" the same way.
 *
 * @example const { exitCode } = await new ChildProcessRunner().run('claude', ['--version'])
 */
export class ChildProcessRunner implements ProcessRunner {
  run(command: string, args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }> {
    const invocation = invocationFor(command, args, process.platform, process.env.PATH ?? process.env.Path ?? '');
    return new Promise((resolve) => {
      execFile(
        invocation.file,
        invocation.args,
        { encoding: 'utf8', windowsHide: true, timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES, windowsVerbatimArguments: invocation.verbatim },
        (error, stdout, stderr) => resolve({ exitCode: exitCodeOf(error), stdout, stderr: stderrOf(error, stderr) }),
      );
    });
  }
}

function exitCodeOf(error: (Error & { code?: unknown }) | null): number {
  if (error === null) return 0;
  if (typeof error.code === 'number') return error.code;
  return error.code === 'ENOENT' ? NOT_FOUND_EXIT_CODE : 1;
}

function stderrOf(error: Error | null, stderr: string): string {
  if (stderr !== '' || error === null) return stderr;
  return error.message;
}

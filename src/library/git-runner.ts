import { execFileSync } from 'node:child_process';

/** Port: runs one git command and returns its trimmed stdout. */
export interface GitRunner {
  run(args: string[], cwd?: string): string;
}

/**
 * Runs the real git binary. Arguments go straight to execFileSync, never
 * through a shell, so a URL or ref with odd characters cannot become a command.
 *
 * @example new ProcessGitRunner().run(['rev-parse', 'HEAD'], '/path/to/repo')
 */
export class ProcessGitRunner implements GitRunner {
  run(args: string[], cwd?: string): string {
    try {
      const output = execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      return output.trim();
    } catch (error) {
      throw describeGitFailure(args, error);
    }
  }
}

function describeGitFailure(args: string[], error: unknown): Error {
  const failure = error as NodeJS.ErrnoException & { stderr?: string };
  if (failure.code === 'ENOENT') {
    return new Error('git is required but was not found on PATH; install git from https://git-scm.com and run the command again.');
  }
  const detail = String(failure.stderr ?? failure.message).trim();
  return new Error(`git ${args.join(' ')} failed: ${detail}`);
}

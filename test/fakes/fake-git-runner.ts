import type { GitRunner } from '../../src/library/git-runner.ts';

/** Records every call; `rev-parse` answers with the configured commit, all else with ''. */
export class FakeGitRunner implements GitRunner {
  calls: { args: string[]; cwd: string | undefined }[] = [];
  private readonly commit: string;

  constructor(commit = 'abc123') {
    this.commit = commit;
  }

  run(args: string[], cwd?: string): string {
    this.calls.push({ args, cwd });
    return args[0] === 'rev-parse' ? this.commit : '';
  }

  argLines(): string[] {
    return this.calls.map((call) => call.args.join(' '));
  }
}

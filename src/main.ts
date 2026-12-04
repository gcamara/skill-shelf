#!/usr/bin/env node
import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { AgentTarget, LibrarySource, PluginHost } from './contracts.ts';
import { addCommand } from './commands/add-command.ts';
import { checkCommand } from './commands/check-command.ts';
import type { CommandContext } from './commands/command-context.ts';
import { listCommand } from './commands/list-command.ts';
import { removeCommand } from './commands/remove-command.ts';
import { statusCommand } from './commands/status-command.ts';
import { syncCommand } from './commands/sync-command.ts';
import { ChildProcessRunner } from './mandatory/process-runner.ts';
import { ClaudeCodePluginHost } from './mandatory/claude-code-plugin-host.ts';
import { CodexPluginHost } from './mandatory/codex-plugin-host.ts';
import { GitLibrarySource, LocalLibrarySource } from './library/git-library-source.ts';
import { ProcessGitRunner } from './library/git-runner.ts';
import { allTargets, selectTargets } from './targets/detect-targets.ts';

const DEFAULT_LIBRARY = 'https://github.com/gcamara/skill-shelf.git';

const USAGE = `Usage: skill-shelf <command> [name] [options]

Commands:
  list              every Skill in the Library by Tier and Area
  add <name>        install one Skill into every detected Tool
  remove <name>     remove an Installation skill-shelf made
  sync              update installed Skills, remove revoked ones, deliver the Mandatory Set
  status            what is installed and what sync would do
  check [directory] run the Check on a Library (default: current directory)

Options:
  --library <url|path>  Library git URL or local folder (default: ${DEFAULT_LIBRARY})
  --ref <ref>           branch or tag (default: main)
  --tool <id>           claude-code or codex; default: every detected Tool
  --project             use the current repository instead of the user folder
  --dry-run             sync: print the plan, change nothing
  --help                show this text`;

interface ParsedInput {
  command: string | undefined;
  positionals: string[];
  options: { library: string; ref: string; tool: string | undefined; project: boolean; dryRun: boolean; help: boolean };
}

function parseInput(argv: string[]): ParsedInput {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      library: { type: 'string', default: DEFAULT_LIBRARY },
      ref: { type: 'string', default: 'main' },
      tool: { type: 'string' },
      project: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  const options = {
    library: values.library ?? DEFAULT_LIBRARY,
    ref: values.ref ?? 'main',
    tool: values.tool,
    project: values.project ?? false,
    dryRun: values['dry-run'] ?? false,
    help: values.help ?? false,
  };
  return { command: positionals[0], positionals: positionals.slice(1), options };
}

function isExistingDirectory(path: string): boolean {
  return existsSync(path) && statSync(path).isDirectory();
}

function chooseLibrarySource(library: string, home: string): LibrarySource {
  const git = new ProcessGitRunner();
  if (isExistingDirectory(library)) return new LocalLibrarySource(git);
  return new GitLibrarySource(git, join(home, '.skill-shelf', 'cache'));
}

// Only add and sync need a detected Tool; the others read what the lockfile lists.
function chooseTargets(command: string, home: string, tool: string | undefined): AgentTarget[] {
  const all = allTargets(home);
  if (command === 'add' || command === 'sync') return selectTargets(all, tool);
  return tool === undefined ? all : selectTargets(all, tool);
}

// SKILL_SHELF_HOME_DIR lets tests and the desktop app point the CLI at another home without touching the real one.
function homeDirectoryOf(): string {
  const override = process.env.SKILL_SHELF_HOME_DIR;
  return override !== undefined && override !== '' ? override : homedir();
}

function buildPluginHosts(): PluginHost[] {
  const runner = new ChildProcessRunner();
  return [new ClaudeCodePluginHost(runner), new CodexPluginHost(runner)];
}

function buildContext(command: string, input: ParsedInput): CommandContext {
  const home = homeDirectoryOf();
  const { options } = input;
  return {
    library: chooseLibrarySource(options.library, home),
    libraryUrl: options.library,
    ref: options.ref,
    targets: chooseTargets(command, home, options.tool),
    scope: options.project ? 'project' : 'user',
    projectRoot: process.cwd(),
    homeDirectory: home,
    pluginHosts: buildPluginHosts(),
    now: () => new Date(),
    print: (line) => console.log(line),
  };
}

async function runCommand(command: string, input: ParsedInput): Promise<number> {
  if (command === 'check') return checkCommand(input.positionals[0] ?? process.cwd(), (line) => console.log(line));
  const context = buildContext(command, input);
  const args = input.options.dryRun ? [...input.positionals, '--dry-run'] : input.positionals;
  if (command === 'list') return listCommand(context, args);
  if (command === 'add') return addCommand(context, args);
  if (command === 'remove') return removeCommand(context, args);
  if (command === 'sync') return syncCommand(context, args);
  if (command === 'status') return statusCommand(context, args);
  throw new Error(`Unknown command "${command}"; expected one of: list, add, remove, sync, status, check.`);
}

async function main(argv: string[]): Promise<number> {
  const input = parseInput(argv);
  if (input.options.help || input.command === undefined) {
    console.log(USAGE);
    return 0;
  }
  return runCommand(input.command, input);
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`skill-shelf: ${message}`);
    process.exitCode = 1;
  },
);

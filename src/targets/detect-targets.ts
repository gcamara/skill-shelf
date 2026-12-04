import type { AgentTarget } from '../contracts.ts';
import { ClaudeCodeTarget } from './claude-code-target.ts';
import { CodexTarget } from './codex-target.ts';

/**
 * Every Target this version knows, detected or not.
 *
 * @example allTargets('/home/ana').map((target) => target.tool) // ['claude-code', 'codex']
 */
export function allTargets(homeDirectory: string): AgentTarget[] {
  return [new ClaudeCodeTarget(homeDirectory), new CodexTarget(homeDirectory)];
}

/**
 * Picks the Targets a command acts on: the named Tool, or every detected one.
 *
 * @example selectTargets(allTargets(home), 'codex') // [CodexTarget]
 */
export function selectTargets(targets: AgentTarget[], toolOption: string | undefined): AgentTarget[] {
  if (toolOption !== undefined) return [namedTarget(targets, toolOption)];
  const detected = targets.filter((target) => target.isDetected());
  if (detected.length > 0) return detected;
  const ids = targets.map((target) => target.tool).join(', ');
  throw new Error(`No supported Tool found on this machine; expected one of: ${ids}. Create its folder or pass --tool <id>.`);
}

function namedTarget(targets: AgentTarget[], toolOption: string): AgentTarget {
  const match = targets.find((target) => target.tool === toolOption);
  if (match) return match;
  const ids = targets.map((target) => target.tool).join(', ');
  throw new Error(`Unknown tool "${toolOption}"; expected one of: ${ids}.`);
}

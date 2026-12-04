import { readYaml } from './yaml-reader.ts';

export interface SkillFrontMatter {
  name: string | null;
  description: string | null;
  /** Lines in the whole SKILL.md, not only the front matter. */
  lineCount: number;
  problems: string[];
}

const FENCE = '---';

/**
 * Reads `name` and `description` from the YAML block that opens a SKILL.md.
 * Never throws: whatever is wrong is listed in `problems`.
 *
 * @example readSkillFrontMatter('---\nname: a\ndescription: b\n---\nBody').name // 'a'
 */
export function readSkillFrontMatter(skillMdText: string): SkillFrontMatter {
  const lines = splitLines(skillMdText);
  const empty: SkillFrontMatter = { name: null, description: null, lineCount: lines.length, problems: [] };
  const block = extractBlock(lines);
  if (typeof block === 'string') return { ...empty, problems: [block] };
  return { ...empty, ...parseBlock(block.join('\n')) };
}

// A trailing newline ends the last line; it does not start another one.
function splitLines(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Returns the lines between the fences, or the problem text. */
function extractBlock(lines: string[]): string[] | string {
  const first = lines[0] ?? '';
  if (first.trimEnd() !== FENCE) {
    return `first line must be "${FENCE}" to open the front matter, found "${first}"`;
  }
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === FENCE);
  if (end === -1) return `front matter is not closed: expected a line "${FENCE}" after the opening one`;
  return lines.slice(1, end);
}

function parseBlock(yamlText: string): Pick<SkillFrontMatter, 'name' | 'description' | 'problems'> {
  let parsed: unknown;
  try {
    parsed = readYaml(yamlText);
  } catch (error) {
    return { name: null, description: null, problems: [(error as Error).message] };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    const found = Array.isArray(parsed) ? 'a list' : parsed === null ? 'nothing' : typeof parsed;
    return { name: null, description: null, problems: [`front matter must be a mapping of keys, found ${found}`] };
  }
  const fields = parsed as Record<string, unknown>;
  return { name: textField(fields['name']), description: textField(fields['description']), problems: [] };
}

function textField(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.trim() === '' ? null : value;
}

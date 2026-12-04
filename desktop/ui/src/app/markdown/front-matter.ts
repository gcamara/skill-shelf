/**
 * Every SKILL.md opens with YAML front matter. Fed to `marked` as it is, the block renders as a
 * rule and a heading made of `name: … description: …`; split off, it can be shown as what it is.
 */

export interface SkillMarkdownParts {
  /** `key: value` lines of the front matter, in file order. Empty when there is none. */
  fields: Array<{ key: string; value: string }>;
  /** The Markdown after the front matter. */
  body: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const FIELD = /^([A-Za-z][\w-]*):\s*(.*)$/;

/**
 * @example splitFrontMatter('---\nname: tdd\n---\n# TDD').fields // [{ key: 'name', value: 'tdd' }]
 */
export function splitFrontMatter(text: string): SkillMarkdownParts {
  const match = FRONT_MATTER.exec(text);
  if (match === null) return { fields: [], body: text };
  return { fields: readFields(match[1] ?? ''), body: text.slice(match[0].length) };
}

/** A line that is not `key: value` continues the field before it, as a folded YAML scalar does. */
function readFields(block: string): Array<{ key: string; value: string }> {
  const fields: Array<{ key: string; value: string }> = [];
  for (const line of block.split(/\r?\n/)) {
    const field = FIELD.exec(line);
    const last = fields.at(-1);
    if (field !== null) fields.push({ key: field[1] ?? '', value: unquote(field[2] ?? '') });
    else if (last !== undefined && line.trim() !== '') last.value = `${last.value} ${line.trim()}`.trim();
  }
  return fields.map((field) => ({ key: field.key, value: field.value.replace(/^[>|][+-]?\s*/, '') }));
}

function unquote(value: string): string {
  const quoted = /^(['"])(.*)\1$/.exec(value.trim());
  return quoted === null ? value.trim() : (quoted[2] ?? '');
}

/**
 * SKILL.md texts for the sample bridge. The first one exercises everything the preview has to
 * render (and the one thing it must not run), so a look at `ng serve` is a real check.
 */

const PIXEL_CHART =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="80"><rect width="320" height="80" fill="#242424"/><rect x="16" y="40" width="40" height="24" fill="#6fd3a0"/><rect x="72" y="24" width="40" height="40" fill="#f0c94a"/><rect x="128" y="12" width="40" height="52" fill="#8ec5ff"/><text x="190" y="46" fill="#ececec" font-family="sans-serif" font-size="14">defects found</text></svg>',
  );

const REVIEW_A_DIFF = `---
name: review-a-diff
description: Review a diff for defects before it is pushed. Use when a change is ready
  and nobody has read it yet.
---

# Review a diff

Read the change the way the person who has to **run it in production** will.

## Steps

1. Read every changed line, not only the summary.
2. For each change, name the input that would break it.
3. Report defects first, with \`file:line\`.

- [x] Correctness
- [ ] Naming
- [ ] Tests cover the new path

## What counts

| Finding | Blocks the push | Example |
|---|---|---|
| Wrong result | yes | off-by-one in a page size |
| Missing test | <span style="color:#f0a44a">sometimes</span> | a new branch with no case |
| Style | <span style="color:#6fd3a0">no</span> | a name you would have picked differently |

\`\`\`ts
interface Finding {
  file: string;
  line: number;
  blocks: boolean;
}

// A finding without a line cannot be acted on.
export function report(findings: Finding[]): string {
  return findings.filter((f) => f.blocks).map((f) => \`\${f.file}:\${f.line}\`).join('\\n');
}
\`\`\`

\`\`\`bash
git diff --stat origin/main...HEAD
\`\`\`

> A review that finds nothing says what it checked.

![Defects found per review](${PIXEL_CHART})

See [How it works](#steps) or the [GitHub docs](https://docs.github.com/pull-requests).

<img src="missing.png" alt="An image this Skill names relative to itself" onerror="document.title='handler ran'">
<script>document.title = 'script ran'</script>
`;

const steps = (name: string, description: string, lines: string[]): string =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name.replace(/-/g, ' ')}\n\n${lines.map((line, index) => `${index + 1}. ${line}`).join('\n')}\n`;

/**
 * @example sampleSkillMarkdown('review-a-diff', 'Review a diff.') // the full sample document
 */
export function sampleSkillMarkdown(name: string, description: string): string {
  if (name === 'review-a-diff') return REVIEW_A_DIFF;
  return steps(name, description, ['Read what is there before changing it.', 'Make the smallest change that does the job.', 'Say what was checked and what was not.']);
}

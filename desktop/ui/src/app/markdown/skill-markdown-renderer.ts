/**
 * Renders a SKILL.md into the preview surface the way md-viewer renders a Markdown document:
 * `marked` with GitHub flavour, then DOM passes for images, heading slugs, task lists and code
 * colouring. Raw HTML in the Markdown is kept (that is how a document colours text or sizes an
 * image), minus what untrusted-html.ts removes.
 *
 * The HTML never goes through Angular's `[innerHTML]`: its sanitizer strips `style` attributes,
 * which would remove shiki's token colours and any colour the document sets itself.
 */
import { Marked } from 'marked';
import { colourCodeBlocks } from './code-highlight';
import { frontMatterTable, lockTaskCheckboxes, resolveImageSources, tagHeadingSlugs } from './document-passes';
import { splitFrontMatter } from './front-matter';
import { disarmUntrustedHtml } from './untrusted-html';

const markdownParser = new Marked({ gfm: true, breaks: false });

/**
 * @example await renderSkillMarkdown(paperElement, skillMarkdownText, 'file:///C:/library/skills/core/tdd/')
 */
export async function renderSkillMarkdown(paper: HTMLElement, text: string, folderUrl: string | null): Promise<void> {
  const parts = splitFrontMatter(text);
  // parsed into a document of its own, which loads nothing and runs nothing, so the passes
  // have been over the markup before any of it reaches the page
  const parsed = new DOMParser().parseFromString(markdownParser.parse(parts.body, { async: false }), 'text/html').body;
  disarmUntrustedHtml(parsed);
  resolveImageSources(parsed, folderUrl);
  tagHeadingSlugs(parsed);
  lockTaskCheckboxes(parsed);
  if (parts.fields.length > 0) parsed.prepend(frontMatterTable(parts.fields));
  paper.replaceChildren(...parsed.childNodes);
  await colourCodeBlocks(paper);
}

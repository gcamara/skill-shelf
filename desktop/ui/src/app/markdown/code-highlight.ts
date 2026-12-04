/**
 * Syntax colouring for fenced code blocks in the rendered preview, on shiki. Ported from
 * md-viewer's highlight.ts.
 *
 * It runs as a pass over the DOM rather than a `marked` renderer hook, so the work can be
 * budgeted without touching the parser. The highlighter is a lazy chunk (shiki-engine.ts): the
 * first document with code shows it plain, then coloured once the chunk lands.
 */
import { CSS_VARIABLES_THEME, type CodeColouring } from './shiki-types';

/** Past this the tokenizer costs more than the colour is worth; the block stays plain. */
const MAX_BLOCK_CHARS = 100 * 1024;
/** Whole-document ceiling, so a file that is mostly code cannot stall a render. */
const MAX_TOTAL_CHARS = 512 * 1024;

const LANG_CLASS = /(?:^|\s)language-([\w+#-]+)/;

/** Fence names marked accepts that shiki spells differently. */
const ALIASES: Record<string, string> = { plaintext: 'text', txt: 'text', ps1: 'powershell', yml: 'yaml' };

let loading: Promise<CodeColouring> | null = null;

function loadCodeColouring(): Promise<CodeColouring> {
  loading ??= import('./shiki-engine').then((engine) => engine.createCodeColouring());
  return loading;
}

/**
 * Colours every fenced block under `root` whose language is known, and resolves with how many.
 * A document without fences never loads the highlighter.
 *
 * @example const coloured = await colourCodeBlocks(paperElement) // 2
 */
export async function colourCodeBlocks(root: HTMLElement): Promise<number> {
  const blocks = [...root.querySelectorAll<HTMLElement>('pre > code')];
  if (blocks.length === 0) return 0;
  const colouring = await loadCodeColouring();
  let budget = MAX_TOTAL_CHARS;
  let coloured = 0;
  for (const code of blocks) {
    const spent = colourOneBlock(code, colouring, budget);
    budget -= spent;
    if (spent > 0) coloured += 1;
  }
  return coloured;
}

/** Returns the characters it coloured, 0 when the block was left plain. */
function colourOneBlock(code: HTMLElement, colouring: CodeColouring, budget: number): number {
  const lang = shikiLanguageOf(code);
  const text = code.textContent ?? '';
  if (lang === null || !colouring.languages.has(lang)) return 0;
  if (text.length === 0 || text.length > MAX_BLOCK_CHARS || text.length > budget) return 0;
  // shiki renders a whole <pre class="shiki"><code>…</code></pre>; only the token spans are
  // wanted, so the `pre > code.language-*` shape (and every rule on it) survives
  const template = document.createElement('template');
  template.innerHTML = colouring.highlighter.codeToHtml(text, { lang, theme: CSS_VARIABLES_THEME });
  const inner = template.content.querySelector('code');
  if (inner === null) return 0;
  code.replaceChildren(...inner.childNodes);
  code.classList.add('shiki');
  return text.length;
}

function shikiLanguageOf(code: HTMLElement): string | null {
  const raw = LANG_CLASS.exec(code.className)?.[1]?.toLowerCase();
  if (raw === undefined) return null;
  return ALIASES[raw] ?? raw;
}

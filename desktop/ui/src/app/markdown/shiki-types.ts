/**
 * The contract between code-highlight.ts and shiki-engine.ts. Kept free of grammar imports so
 * the first bundle can name the theme without carrying the grammars. Ported from md-viewer's
 * shikitypes.ts.
 */
import type { HighlighterCore } from '@shikijs/core';

/**
 * The default theme paints every token with a `var(--shiki-token-*)`, and markdown-paper.css
 * points those at the `--hl-*` palette, so the paper's colours and the code's stay one set.
 */
export const CSS_VARIABLES_THEME = 'css-variables';

export interface CodeColouring {
  highlighter: HighlighterCore;
  /** Grammar names plus their aliases (`ts`, `sh`, `yml`, ...), lower-case. */
  languages: Set<string>;
}

/**
 * The syntax highlighter, in a chunk of its own: code-highlight.ts imports it dynamically the
 * first time a document has a fenced block. Grammars are JSON regex tables, the TypeScript one
 * alone is bigger than the rest of the interface, so a Skill without code never pays for them.
 *
 * Ported from md-viewer's shiki.entry.ts, with the same grammar list: a fence with an unlisted
 * language stays plain text. The JavaScript regex engine is used instead of the Oniguruma wasm
 * so nothing has to be fetched from file:// at runtime.
 */
import { createCssVariablesTheme, createHighlighterCoreSync } from '@shikijs/core';
import type { LanguageRegistration } from '@shikijs/core';
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';
import bash from '@shikijs/langs/bash';
import csharp from '@shikijs/langs/csharp';
import css from '@shikijs/langs/css';
import diff from '@shikijs/langs/diff';
import docker from '@shikijs/langs/docker';
import go from '@shikijs/langs/go';
import html from '@shikijs/langs/html';
import ini from '@shikijs/langs/ini';
import java from '@shikijs/langs/java';
import javascript from '@shikijs/langs/javascript';
import json from '@shikijs/langs/json';
import jsx from '@shikijs/langs/jsx';
import kotlin from '@shikijs/langs/kotlin';
import markdown from '@shikijs/langs/markdown';
import powershell from '@shikijs/langs/powershell';
import python from '@shikijs/langs/python';
import rust from '@shikijs/langs/rust';
import scss from '@shikijs/langs/scss';
import sql from '@shikijs/langs/sql';
import tsx from '@shikijs/langs/tsx';
import typescript from '@shikijs/langs/typescript';
import xml from '@shikijs/langs/xml';
import yaml from '@shikijs/langs/yaml';
import { CSS_VARIABLES_THEME, type CodeColouring } from './shiki-types';

const LANGS: LanguageRegistration[][] = [
  bash, csharp, css, diff, docker, go, html, ini, java, javascript, json, jsx, kotlin, markdown,
  powershell, python, rust, scss, sql, tsx, typescript, xml, yaml,
];

/**
 * @example const colouring = createCodeColouring(); colouring.languages.has('ts') // true
 */
export function createCodeColouring(): CodeColouring {
  const theme = createCssVariablesTheme({ name: CSS_VARIABLES_THEME, variablePrefix: '--shiki-', variableDefaults: {}, fontStyle: true });
  const highlighter = createHighlighterCoreSync({ langs: LANGS, themes: [theme], engine: createJavaScriptRegexEngine({ forgiving: true }) });
  return { highlighter, languages: knownLanguageNames() };
}

function knownLanguageNames(): Set<string> {
  const names = new Set<string>();
  for (const lang of LANGS.flat()) {
    names.add(lang.name.toLowerCase());
    for (const alias of lang.aliases ?? []) names.add(alias.toLowerCase());
  }
  return names;
}

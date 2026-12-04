/**
 * A SKILL.md is written by other people (the Library, a pull request) and the page that shows it
 * holds a bridge that can install, propose and approve. The page's Content-Security-Policy is
 * what stops script; this pass removes what the policy does not cover: elements that restyle or
 * re-point the app, and handlers that would only produce policy noise.
 */

/** Elements that have no place in a rendered Skill: they run, embed, submit or restyle the app. */
const REMOVED_ELEMENTS = 'script, style, link, meta, base, iframe, frame, object, embed, form, dialog';

const UNSAFE_URL = /^\s*(?:javascript|vbscript|data:text\/html)/i;

/**
 * @example disarmUntrustedHtml(template.content) // before the fragment is attached
 */
export function disarmUntrustedHtml(root: ParentNode): void {
  root.querySelectorAll(REMOVED_ELEMENTS).forEach((element) => element.remove());
  root.querySelectorAll('*').forEach(stripActiveAttributes);
}

function stripActiveAttributes(element: Element): void {
  for (const attribute of [...element.attributes]) {
    if (isActiveAttribute(attribute)) element.removeAttribute(attribute.name);
  }
}

function isActiveAttribute(attribute: Attr): boolean {
  const name = attribute.name.toLowerCase();
  if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') return true;
  return (name === 'href' || name === 'src' || name === 'xlink:href') && UNSAFE_URL.test(attribute.value);
}

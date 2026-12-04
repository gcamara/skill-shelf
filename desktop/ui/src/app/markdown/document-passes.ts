/**
 * The DOM passes md-viewer runs after `marked`, ported from its app.ts: image sources, heading
 * slugs and task-list checkboxes. The front matter table is this app's own.
 */

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * Markdown names its images relative to itself, but the preview is a page of the app, so
 * `![](shot.png)` would resolve against the app's own folder and never load. Each relative
 * source is pointed at the Skill's folder instead. Anything already unambiguous (a data URI, a
 * web address) is left alone, as is everything when the folder is not known.
 *
 * @example resolveImageSources(fragment, 'file:///C:/library/skills/core/tdd/')
 */
export function resolveImageSources(root: ParentNode, folderUrl: string | null): void {
  if (folderUrl === null) return;
  for (const image of root.querySelectorAll('img')) {
    const source = image.getAttribute('src') ?? '';
    if (source === '' || HAS_SCHEME.test(source)) continue;
    image.setAttribute('src', urlUnder(folderUrl, source));
  }
}

function urlUnder(folderUrl: string, relative: string): string {
  try {
    return new URL(relative, folderUrl).toString();
  } catch {
    return relative;
  }
}

/**
 * GitHub-style slugs so in-document `#anchor` links resolve. Kept in a data attribute rather
 * than `id` because several documents share the page and ids must stay unique.
 *
 * @example tagHeadingSlugs(fragment) // <h2 data-slug="how-it-works">
 */
export function tagHeadingSlugs(root: ParentNode): void {
  const used = new Map<string, number>();
  root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6').forEach((heading) => {
    const base = slugOf(heading.textContent ?? '');
    const seen = used.get(base) ?? 0;
    used.set(base, seen + 1);
    heading.dataset['slug'] = seen > 0 ? `${base}-${seen}` : base;
  });
}

function slugOf(text: string): string {
  return text.trim().toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
}

/**
 * The preview is read-only: a task list shows its state and cannot be ticked.
 *
 * @example lockTaskCheckboxes(fragment)
 */
export function lockTaskCheckboxes(root: ParentNode): void {
  root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((box) => {
    box.disabled = true;
  });
}

/**
 * The front matter as a two-column table, built with text nodes so no value is read as HTML.
 *
 * @example fragment.prepend(frontMatterTable([{ key: 'name', value: 'tdd' }]))
 */
export function frontMatterTable(fields: Array<{ key: string; value: string }>): HTMLTableElement {
  const table = document.createElement('table');
  table.className = 'front-matter';
  for (const field of fields) {
    const row = table.insertRow();
    const key = document.createElement('th');
    key.scope = 'row';
    key.textContent = field.key;
    row.append(key);
    row.insertCell().textContent = field.value;
  }
  return table;
}

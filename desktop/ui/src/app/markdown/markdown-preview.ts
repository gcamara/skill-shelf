import { ChangeDetectionStrategy, Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { renderSkillMarkdown } from './skill-markdown-renderer';

const WEB_LINK = /^https?:/i;

/**
 * The rendered view of one SKILL.md.
 *
 * @example <app-markdown-preview [markdown]="text" [folderUrl]="folderUrl" />
 */
@Component({
  selector: 'app-markdown-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<article #paper class="paper md-body" (click)="followLink($event)"></article>`,
  styles: `:host { display: block; min-height: 100%; }`,
})
export class MarkdownPreview {
  readonly markdown = input.required<string>();
  /** The `file:` URL of the Skill's folder, for the images it names relative to itself. */
  readonly folderUrl = input<string | null>(null);

  private readonly paper = viewChild.required<ElementRef<HTMLElement>>('paper');

  constructor() {
    effect(() => {
      void renderSkillMarkdown(this.paper().nativeElement, this.markdown(), this.folderUrl());
    });
  }

  /**
   * A link in the document never navigates the app window: a web address goes to the system
   * browser (the main process turns `window.open` into that), `#anchor` scrolls, and anything
   * else is ignored.
   */
  protected followLink(event: MouseEvent): void {
    const anchor = (event.target as HTMLElement).closest('a');
    if (anchor === null) return;
    event.preventDefault();
    const href = anchor.getAttribute('href') ?? '';
    if (WEB_LINK.test(href)) window.open(href, '_blank', 'noopener');
    else if (href.startsWith('#')) this.scrollToHeading(href.slice(1));
  }

  private scrollToHeading(anchor: string): void {
    const slug = safeDecode(anchor).toLowerCase();
    const heading = this.paper().nativeElement.querySelector(`[data-slug="${CSS.escape(slug)}"]`);
    heading?.scrollIntoView({ block: 'start' });
  }
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

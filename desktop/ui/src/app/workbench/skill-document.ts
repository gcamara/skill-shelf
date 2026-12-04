import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, resource, signal } from '@angular/core';
import { DESK_BRIDGE, type CatalogEntry } from '../bridge/desk-bridge';
import { MarkdownPreview } from '../markdown/markdown-preview';
import { AccountDesk } from './account-desk';
import { OwnerActions } from './owner-actions';
import { libraryPathOf, toolStateOf } from './skill-facts';
import { WorkbenchStore } from './workbench-store';

type DocumentView = 'preview' | 'source' | 'owners' | 'machine';

interface SkillFile {
  markdown: string;
  folderUrl: string;
}

/**
 * One open Skill: where it lives, what can be done with it here, and its SKILL.md as a rendered
 * preview or as source.
 *
 * @example <app-skill-document [entry]="entry" />
 */
@Component({
  selector: 'app-skill-document',
  imports: [MarkdownPreview, OwnerActions],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './skill-document.html',
  styleUrl: './skill-document.css',
})
export class SkillDocument {
  readonly entry = input.required<CatalogEntry>();

  protected readonly store = inject(WorkbenchStore);
  protected readonly account = inject(AccountDesk);
  private readonly bridge = inject(DESK_BRIDGE);

  /** The SKILL.md being edited, or null when nothing is. Dropped when another Skill is shown. */
  protected readonly draft = linkedSignal<string, string | null>({ source: () => this.entry().name, computation: () => null });

  protected readonly view = signal<DocumentView>('preview');
  protected readonly views: ReadonlyArray<{ id: DocumentView; label: string }> = [
    { id: 'preview', label: 'Preview' },
    { id: 'source', label: 'SKILL.md' },
    { id: 'owners', label: 'Owners' },
    { id: 'machine', label: 'This machine' },
  ];

  /**
   * Fetched per Skill name and per Library commit: switching document tabs shows the right
   * file, and a Sync that brings a new Revision replaces the one on screen.
   */
  protected readonly file = resource<SkillFile, { name: string; commit: string }>({
    params: () => ({ name: this.entry().name, commit: this.store.overview()?.commit ?? '' }),
    loader: ({ params }) => this.readSkillFile(params.name),
  });

  protected readonly path = computed(() => libraryPathOf(this.entry()));
  protected readonly installed = computed(() => this.entry().installedIn.length > 0);
  protected readonly toolStates = computed(() => (this.store.overview()?.tools ?? []).map((tool) => ({ label: tool.label, state: toolStateOf(this.entry(), tool) })));

  protected type(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  /** The main process runs the Check on the draft first; a failure comes back as the notice and the draft stays. */
  protected async proposeEdit(): Promise<void> {
    const skillMarkdown = this.draft();
    if (skillMarkdown === null) return;
    if (await this.store.propose({ kind: 'edit', name: this.entry().name, skillMarkdown })) this.draft.set(null);
  }

  private async readSkillFile(name: string): Promise<SkillFile> {
    const [markdown, folderUrl] = await Promise.all([this.bridge.skillMarkdown(name), this.bridge.skillFolderUrl(name)]);
    return { markdown, folderUrl };
  }
}

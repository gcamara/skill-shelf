import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ThemeSwitch } from '../theme/theme-switch';
import { DocumentTabs } from './document-tabs';
import { LibrarySettings } from './library-settings';
import { LibraryTree } from './library-tree';
import { AccountControl } from './account-control';
import { BottomPanel } from './bottom-panel';
import { SkillInspector, StatusStrip } from './side-panels';
import { SkillDocument } from './skill-document';
import { WorkbenchStore } from './workbench-store';

/**
 * The one screen of the app: the Library on the left, open Skills as tabbed documents in the
 * middle, the facts of the open Skill on the right, activity underneath.
 *
 * @example <app-workbench />
 */
@Component({
  selector: 'app-workbench',
  imports: [AccountControl, BottomPanel, DocumentTabs, LibrarySettings, LibraryTree, SkillDocument, SkillInspector, StatusStrip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workbench.html',
  styleUrl: './workbench.css',
})
export class Workbench {
  protected readonly store = inject(WorkbenchStore);
  protected readonly themes = inject(ThemeSwitch);

  /** `owner/name` of the Library, which is how people say it. */
  protected readonly libraryName = computed(() => {
    const url = this.store.overview()?.libraryUrl ?? '';
    return url.replace(/^https?:\/\/[^/]+\//, '').replace(/\.git$/, '');
  });

  constructor() {
    void this.store.start();
  }

  protected search(event: Event): void {
    void this.store.search((event.target as HTMLInputElement).value);
  }
}

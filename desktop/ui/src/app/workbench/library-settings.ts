import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, linkedSignal, resource, signal, viewChild } from '@angular/core';
import { reasonOf } from '../bridge/bridge-failure';
import { DESK_BRIDGE } from '../bridge/desk-bridge';

/** Where a person without git gets it. Opened in the system browser by the main process. */
const GIT_DOWNLOAD_URL = 'https://git-scm.com/downloads';

/**
 * The app's own settings: which Library this machine follows. Saving restarts the app on the
 * new Library. Also says what the machine lacks, because without git no Library can be fetched.
 *
 * @example <app-library-settings #settings /> <button (click)="settings.open()">Settings</button>
 */
@Component({
  selector: 'app-library-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (missing().length > 0) {
      <div class="lacking" role="alert">
        <span><strong>{{ missing().join(', ') }}</strong> was not found on this machine. skill-shelf needs it to fetch the Library. Install it, then open the app again.</span>
        <button class="btn" (click)="openDownloadPage()">Get git</button>
      </div>
    }
    <dialog #dialog aria-labelledby="settings-title" (close)="problem.set(null)">
      <h2 id="settings-title">Settings</h2>
      <label for="library-url">Library</label>
      <input id="library-url" class="mono" type="text" spellcheck="false" [value]="typed()" [disabled]="locked() || saving()" (input)="type($event)" />
      @if (locked()) {
        <p class="muted">Set by the SKILL_SHELF_LIBRARY variable for this run. Unset it to choose a Library here.</p>
      } @else {
        <p class="muted">A GitHub repository, like https://github.com/owner/name.git, or a folder on this machine. The app restarts to switch.</p>
      }
      @if (problem(); as message) {
        <p class="bad" role="alert">{{ message }}</p>
      }
      <div class="actions">
        <button class="btn" [disabled]="locked() || saving() || typed().trim() === shipped()" (click)="choose(shipped())">Use the default Library</button>
        <span class="grow"></span>
        <button class="btn" (click)="dialog.close()">Close</button>
        <button class="btn primary" [disabled]="!changed() || saving()" (click)="choose(typed())">{{ saving() ? 'Restarting' : 'Save and restart' }}</button>
      </div>
    </dialog>
  `,
  styles: `
    .lacking { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 12px; border-bottom: 1px solid var(--line); background: var(--raised); color: var(--warn); }
    dialog { width: min(560px, calc(100vw - 48px)); padding: 20px; border: 1px solid var(--line-2); border-radius: 10px; background: var(--panel); color: var(--text); }
    dialog::backdrop { background: rgb(0 0 0 / 0.45); }
    h2 { margin: 0 0 16px; font-size: 16px; }
    label { display: block; margin-bottom: 6px; color: var(--muted); }
    input { width: 100%; height: 34px; padding: 0 10px; border: 1px solid var(--line-2); border-radius: 6px; background: var(--bg); color: var(--text); }
    p { margin: 8px 0 0; }
    .bad { color: var(--bad); user-select: text; }
    .actions { display: flex; align-items: center; gap: 8px; margin-top: 20px; }
    .grow { flex: 1; }
  `,
})
export class LibrarySettings {
  private readonly bridge = inject(DESK_BRIDGE);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly setup = resource({ loader: () => this.bridge.setup() });
  protected readonly missing = computed(() => this.setup.value()?.missingPrograms ?? []);
  protected readonly locked = computed(() => this.setup.value()?.lockedByEnvironment ?? true);
  protected readonly shipped = computed(() => this.setup.value()?.defaultLibraryUrl ?? '');
  private readonly current = computed(() => this.setup.value()?.libraryUrl ?? '');

  /** Starts as the Library in use and follows the keyboard from there. */
  protected readonly typed = linkedSignal(() => this.current());
  protected readonly changed = computed(() => !this.locked() && this.typed().trim() !== '' && this.typed().trim() !== this.current());
  protected readonly saving = signal(false);
  protected readonly problem = signal<string | null>(null);

  open(): void {
    this.typed.set(this.current());
    this.dialog().nativeElement.showModal();
  }

  protected type(event: Event): void {
    this.typed.set((event.target as HTMLInputElement).value);
  }

  /** On success the app restarts and this page goes away, so only a refusal comes back here. */
  protected async choose(libraryUrl: string): Promise<void> {
    this.saving.set(true);
    this.problem.set(null);
    try {
      await this.bridge.chooseLibrary(libraryUrl);
    } catch (error) {
      this.problem.set(reasonOf(error));
      this.saving.set(false);
    }
  }

  protected openDownloadPage(): void {
    window.open(GIT_DOWNLOAD_URL, '_blank', 'noopener');
  }
}

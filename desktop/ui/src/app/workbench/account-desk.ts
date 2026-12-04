import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { DESK_BRIDGE, type CatalogEntry, type DeviceSignIn, type PullRequestSummary } from '../bridge/desk-bridge';
import { mayManageSkill } from './skill-facts';
import { WorkbenchStore } from './workbench-store';

/**
 * Who is signed in and what waits on them: GitHub's device flow, the open pull requests and
 * the approval. Nobody signed in is the normal case, so nothing here asks GitHub until someone is.
 *
 * @example const account = inject(AccountDesk); await account.beginSignIn();
 */
@Injectable({ providedIn: 'root' })
export class AccountDesk {
  private readonly bridge = inject(DESK_BRIDGE);
  private readonly store = inject(WorkbenchStore);

  readonly person = computed(() => this.store.overview()?.person ?? null);
  readonly signInAvailable = computed(() => this.store.overview()?.signInAvailable ?? false);
  /** The code to type at GitHub, from the moment sign-in starts until the person finishes there. */
  readonly pendingSignIn = signal<DeviceSignIn | null>(null);
  readonly pullRequests = signal<PullRequestSummary[]>([]);
  readonly waitingOnMe = computed(() => this.pullRequests().filter((pullRequest) => pullRequest.waitsOnMe).length);

  constructor() {
    // every overview (a Sync, a sign-in, a sign-out) can change what waits on the person
    effect(() => {
      this.store.overview();
      untracked(() => void this.refreshPullRequests());
    });
  }

  /** True when the signed-in person may propose changes to this Skill: its Owner, or a Maintainer. */
  mayManage(entry: CatalogEntry): boolean {
    return mayManageSkill(entry, this.person());
  }

  async beginSignIn(): Promise<void> {
    await this.store.guard(async () => this.pendingSignIn.set(await this.bridge.beginSignIn()));
  }

  async signOut(): Promise<void> {
    await this.store.guard(() => this.bridge.signOut());
  }

  async approve(pullRequestNumber: number): Promise<void> {
    await this.store.guard(async () => {
      await this.bridge.approve(pullRequestNumber);
      this.store.notice.set(`Approved pull request #${pullRequestNumber}.`);
    });
    await this.refreshPullRequests();
  }

  async refreshPullRequests(): Promise<void> {
    if (this.person() === null) return this.pullRequests.set([]);
    this.pendingSignIn.set(null);
    await this.store.guard(async () => this.pullRequests.set(await this.bridge.pullRequests()));
  }
}

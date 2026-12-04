import type { PullRequestSummary } from '../../shared/desktop-bridge.ts';
import type { GitHubGateway, GitHubUser } from '../ports.ts';

/**
 * The gateway for a Library that is a folder on this machine, which the CLI
 * accepts and the app must too. Browsing, installing and Sync need no GitHub;
 * everything that is a pull request or a review refuses with a reason, and the
 * list of pull requests is simply empty.
 *
 * @example const gateway = new LocalLibraryGateway('C:/work/my-library')
 */
export class LocalLibraryGateway implements GitHubGateway {
  private readonly libraryPath: string;

  constructor(libraryPath: string) {
    this.libraryPath = libraryPath;
  }

  currentUser(): Promise<GitHubUser> {
    return this.refuse('sign in');
  }

  async canMaintain(): Promise<boolean> {
    return false;
  }

  async openPullRequests(): Promise<PullRequestSummary[]> {
    return [];
  }

  approve(): Promise<void> {
    return this.refuse('approve a pull request');
  }

  propose(): Promise<PullRequestSummary> {
    return this.refuse('open a pull request');
  }

  private refuse(action: string): Promise<never> {
    return Promise.reject(new Error(`Cannot ${action}: Library "${this.libraryPath}" is a local folder; expected a GitHub repository (https://github.com/<owner>/<repo>.git).`));
  }
}

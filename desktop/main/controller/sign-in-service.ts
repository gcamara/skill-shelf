import type { DeviceSignIn, SignedInPerson } from '../../shared/desktop-bridge.ts';
import type { DeviceFlowGateway, DeviceGrant, GitHubGateway, Logger, TokenVault } from '../ports.ts';

export interface SignInDeps {
  flow: DeviceFlowGateway;
  vault: TokenVault;
  github: GitHubGateway;
  logger: Logger;
  /** Called once the person is signed in or out, with the new state. */
  onChange: (person: SignedInPerson | null) => void;
}

/**
 * Who is signed in. The token moves only between the device flow and the
 * vault; this class hands out the person, never the token.
 *
 * @example const grant = await signIn.begin('Iv1.abc'); // show grant.userCode, the person finishes in the browser
 */
export class SignInService {
  private readonly deps: SignInDeps;
  private person: SignedInPerson | null = null;

  constructor(deps: SignInDeps) {
    this.deps = deps;
  }

  current(): SignedInPerson | null {
    return this.person;
  }

  /** Picks up a token stored by an earlier run; a token GitHub no longer accepts is dropped. */
  async restore(): Promise<void> {
    if (this.deps.vault.load() === null) return;
    try {
      this.person = await this.loadPerson();
    } catch (error) {
      this.deps.logger.warn('sign-in-restore-failed', { reason: messageOf(error) });
    }
  }

  async begin(clientId: string): Promise<DeviceSignIn> {
    const grant = await this.deps.flow.start(clientId);
    void this.finish(clientId, grant);
    return { userCode: grant.userCode, verificationUrl: grant.verificationUrl, expiresAt: grant.expiresAt.toISOString() };
  }

  signOut(): void {
    this.deps.vault.clear();
    this.person = null;
    this.deps.onChange(null);
  }

  private async finish(clientId: string, grant: DeviceGrant): Promise<void> {
    try {
      this.deps.vault.save(await this.deps.flow.awaitToken(clientId, grant));
      this.person = await this.loadPerson();
      this.deps.onChange(this.person);
    } catch (error) {
      this.deps.vault.clear();
      this.deps.logger.warn('sign-in-failed', { reason: messageOf(error) });
    }
  }

  private async loadPerson(): Promise<SignedInPerson> {
    const [user, isMaintainer] = await Promise.all([this.deps.github.currentUser(), this.deps.github.canMaintain()]);
    return { handle: user.handle, avatarUrl: user.avatarUrl, isMaintainer };
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

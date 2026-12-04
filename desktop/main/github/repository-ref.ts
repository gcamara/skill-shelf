export interface RepositoryRef {
  owner: string;
  repo: string;
}

const HTTPS_FORM = /^https:\/\/github\.com\/([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/;
const SSH_FORM = /^git@github\.com:([^/\s]+)\/([^/\s]+?)(?:\.git)?$/;

/**
 * Reads the GitHub owner and repository out of the Library's git URL.
 *
 * @example parseRepositoryRef('https://github.com/gcamara/skill-shelf.git') // { owner: 'gcamara', repo: 'skill-shelf' }
 * @throws Error naming the URL when it is not a github.com repository.
 */
export function parseRepositoryRef(libraryUrl: string): RepositoryRef {
  const match = HTTPS_FORM.exec(libraryUrl) ?? SSH_FORM.exec(libraryUrl);
  const owner = match?.[1];
  const repo = match?.[2];
  if (owner === undefined || repo === undefined) {
    throw new Error(`Library "${libraryUrl}" is not a GitHub repository; expected https://github.com/<owner>/<repo>.git.`);
  }
  return { owner, repo };
}

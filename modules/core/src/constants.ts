// Values the interface needs too. No Node import here: the renderer imports
// this module through "@psdk-lab/core/constants" (the main entry is Node-only).

/** GitLab project of Pokémon SDK. */
export const PSDK_PROJECT = 'pokemonsdk/pokemonsdk';

/** Label maintainers put on MRs ready to be tested. */
export const TEST_LABEL = 'Need to be tested';

/** Session folder of an MR head, ex. mr-101-7a4d9c2. */
export function sessionId(mrIid: number, sha: string): string {
  return `mr-${mrIid}-${sha.slice(0, 7)}`;
}

/** Why a downloaded resource is refused (it never becomes ready). */
export const RESOURCE_PROBLEMS = [
  'no-asset', // nothing published for this system
  'checksum-mismatch', // not the file announced by the release
  'unreadable', // the archive cannot be extracted
  'incomplete', // extracted, but required files are missing
] as const;
export type ResourceProblem = (typeof RESOURCE_PROBLEMS)[number];

/** PSDK Lab OAuth application ID (not secret). Empty: token sign-in only. */
export const GITLAB_CLIENT_ID = '';

/** Callback registered on the OAuth application, listened to only while signing in. */
export const GITLAB_REDIRECT_URI = 'http://127.0.0.1:41917/callback';

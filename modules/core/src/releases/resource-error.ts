import type { ResourceProblem } from '../constants';

/**
 * The PSDK binaries cannot be used. Only the message crosses IPC, so it
 * carries the step and the problem: "[binaries/incomplete] ...".
 */
export class ResourceError extends Error {
  constructor(
    readonly problem: ResourceProblem,
    detail: string,
  ) {
    super(`[binaries/${problem}] ${detail}`);
  }
}

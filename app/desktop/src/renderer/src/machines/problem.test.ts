import type { MergeRequest } from '@psdk-lab/core';
import { RESOURCE_PROBLEMS } from '@psdk-lab/core/constants';
import { describe, expect, it } from 'vitest';
import { createActor, fromPromise, waitFor } from 'xstate';
import type { MrSelection, SessionReport } from '../../../shared/ipc';
import { splitFailure, workflowMachine } from './workflow';

const mr = { iid: 1, sha: 'abcdef0123', title: 'Fix' } as MergeRequest;

describe('refused resource', () => {
  for (const problem of RESOURCE_PROBLEMS)
    it(`is never ready: ${problem}`, async () => {
      const machine = workflowMachine.provide({
        actors: {
          prepare: fromPromise<SessionReport, MrSelection>(async () => {
            throw new Error(
              `Error invoking remote method 'session:prepare': Error: [binaries/${problem}] Windows.7z`,
            );
          }),
        },
      });
      const actor = createActor(machine).start();
      actor.send({ type: 'SELECT', mr });
      actor.send({ type: 'PREPARE' });
      const { context } = await waitFor(actor, (s) => s.matches('failed'));
      expect(context).toMatchObject({
        problem,
        failedStep: 'binaries',
        error: 'Windows.7z',
        session: null,
      });
    });

  it('keeps ordinary failures without a problem', () => {
    expect(splitFailure('[binaries] HTTP 503')).toEqual({
      step: 'binaries',
      problem: null,
      message: 'HTTP 503',
    });
  });
});

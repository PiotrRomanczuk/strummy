'use client';

import { useCallback, useRef, useState } from 'react';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import {
  canSaveAgain,
  type ChordQuizAttemptInput,
  type ChordQuizSaveError,
} from '@/schemas/ChordQuizAttemptSchema';

export type SubmitState = 'idle' | 'submitting' | 'saved' | 'error';

/**
 * Saves a finished round once. After a failure the same round can be sent again:
 * the server stores each answer once, also when only its reply was lost.
 */
export function useQuizSave(assignmentId?: string) {
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [submitError, setSubmitError] = useState<ChordQuizSaveError | null>(null);
  const submittedRef = useRef(false);
  // An answer that comes back after a new round began belongs to nobody.
  const roundRef = useRef(0);

  const save = useCallback(
    (attempts: ChordQuizAttemptInput[]) => {
      if (submittedRef.current || attempts.length === 0) return;
      submittedRef.current = true;
      setSubmitState('submitting');
      setSubmitError(null);

      const round = roundRef.current;
      submitChordQuizSession(attempts, assignmentId)
        .then((result) => {
          if (round !== roundRef.current) return;
          setSubmitState('error' in result ? 'error' : 'saved');
          if ('error' in result) setSubmitError(result.error);
        })
        // What was thrown is not for the student: in production React replaces a
        // server action's error with an English note of its own.
        .catch(() => {
          if (round !== roundRef.current) return;
          setSubmitState('error');
          setSubmitError('save_failed');
        });
    },
    [assignmentId]
  );

  const retry = useCallback(
    (attempts: ChordQuizAttemptInput[]) => {
      submittedRef.current = false;
      save(attempts);
    },
    [save]
  );

  const reset = useCallback(() => {
    roundRef.current += 1;
    submittedRef.current = false;
    setSubmitState('idle');
    setSubmitError(null);
  }, []);

  /** A round that is not stored yet and still can be. */
  const isUnsaved = submitError !== null && canSaveAgain(submitError);

  return { submitState, submitError, isUnsaved, save, retry, reset };
}

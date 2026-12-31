'use client';

import { useCallback, useRef, useState } from 'react';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import type { ChordQuizAttemptInput } from '@/schemas/ChordQuizAttemptSchema';

export type SubmitState = 'idle' | 'submitting' | 'saved' | 'error';

/** Saves a finished round once; after a failure the same round can be sent again. */
export function useQuizSave(assignmentId?: string) {
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittedRef = useRef(false);
  const attemptsSavedRef = useRef(false);
  // An answer that comes back after a new round began belongs to nobody.
  const roundRef = useRef(0);

  const save = useCallback(
    (attempts: ChordQuizAttemptInput[]) => {
      if (submittedRef.current || attempts.length === 0) return;
      submittedRef.current = true;
      setSubmitState('submitting');
      setSubmitError(null);

      const round = roundRef.current;
      const repeat = attemptsSavedRef.current ? [{ attemptsSaved: true }] : [];
      submitChordQuizSession(attempts, assignmentId, ...repeat)
        .then((result) => {
          if (round !== roundRef.current) return;
          setSubmitState('error' in result ? 'error' : 'saved');
          if (!('error' in result)) return;
          setSubmitError(result.error);
          attemptsSavedRef.current = result.attemptsSaved === true;
        })
        // What was thrown is not for the student: in production React replaces a
        // server action's error with an English note of its own.
        .catch(() => {
          if (round === roundRef.current) setSubmitState('error');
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
    attemptsSavedRef.current = false;
    setSubmitState('idle');
    setSubmitError(null);
  }, []);

  return { submitState, submitError, save, retry, reset };
}

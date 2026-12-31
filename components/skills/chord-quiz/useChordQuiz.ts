'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { MAX_RESPONSE_TIME_MS, type ChordQuizAttemptInput } from '@/schemas/ChordQuizAttemptSchema';
import { buildSession, newAttemptId, type QuizQuestion } from './chord-quiz.helpers';

export type QuizPhase = 'answering' | 'reveal' | 'finished';

export interface UseChordQuizOptions {
  questionCount: number;
  /** Override the chord pool — primarily for testing or future difficulty tiers. */
  pool?: typeof CHORD_VOICINGS;
  /** Names to draw distractors from (default: the pool's own). A drill or a review
   *  passes the full library so a small pool doesn't starve for distractors. */
  distractorNames?: readonly string[];
}

export interface UseChordQuizState {
  questions: QuizQuestion[];
  currentIndex: number;
  current: QuizQuestion | undefined;
  phase: QuizPhase;
  selected: string | null;
  attempts: ChordQuizAttemptInput[];
  score: number;
  selectAnswer: (option: string) => void;
  next: () => void;
  /** End the session after the current reveal (e.g. out of hearts). */
  finish: () => void;
  restart: () => void;
}

/**
 * Owns quiz session state. Tracks per-question response time, accumulates
 * attempts in shape ready to ship to the server action.
 */
export function useChordQuiz({
  questionCount,
  pool,
  distractorNames,
}: UseChordQuizOptions): UseChordQuizState {
  const [sessionKey, setSessionKey] = useState(0);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [phase, setPhase] = useState<QuizPhase>('answering');
  const [selected, setSelected] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<ChordQuizAttemptInput[]>([]);
  const questionStartRef = useRef<number>(Date.now());

  // The round is drawn from the options as they are when it starts. Saving a
  // round refreshes the page, which hands down new ones (fewer due chords, a new
  // drill object); drawing again then put other chords under the summary.
  const optionsRef = useRef({ questionCount, pool, distractorNames });
  useEffect(() => {
    optionsRef.current = { questionCount, pool, distractorNames };
  });

  // Built after mount, never during render. `buildSession` draws on Math.random,
  // so computing it inline gave the server one set of questions and the
  // hydrating client a different one — a whole-subtree hydration mismatch
  // (React #418) on every visit, since the two chord diagrams disagreed.
  // Starting empty means the server and the first client render agree; the
  // effect then fills it in. Consumers already handle an undefined `current`.
  useEffect(() => {
    const options = optionsRef.current;
    setQuestions(
      buildSession(
        options.questionCount,
        options.pool ?? CHORD_VOICINGS,
        Math.random,
        options.distractorNames
      )
    );
    // Start the clock when the first question actually appears, not when the
    // hook was created — otherwise mount latency is billed to the SRS as the
    // student's response time.
    questionStartRef.current = Date.now();
    // Bumping sessionKey (restart, mode change) is the only thing that redraws.
  }, [sessionKey]);

  const current = questions[currentIndex];

  const selectAnswer = useCallback(
    (option: string) => {
      if (phase !== 'answering' || !current) return;
      const isCorrect = option === current.voicing.name;
      const elapsedMs = Math.max(0, Date.now() - questionStartRef.current);
      const id = newAttemptId();
      setSelected(option);
      setPhase('reveal');
      setAttempts((prev) => [
        ...prev,
        {
          id,
          chord_id: current.voicing.id,
          selected_answer: option,
          is_correct: isCorrect,
          // After a long break there is no response time to speak of. Sending it
          // made the save refuse the whole round, and it would skew the average.
          response_time_ms: elapsedMs > MAX_RESPONSE_TIME_MS ? undefined : elapsedMs,
        },
      ]);
    },
    [phase, current]
  );

  const next = useCallback(() => {
    if (phase !== 'reveal') return;
    if (currentIndex + 1 >= questions.length) {
      setPhase('finished');
      return;
    }
    setCurrentIndex((i) => i + 1);
    setSelected(null);
    setPhase('answering');
    questionStartRef.current = Date.now();
  }, [phase, currentIndex, questions.length]);

  const finish = useCallback(() => {
    if (phase === 'reveal') setPhase('finished');
  }, [phase]);

  const restart = useCallback(() => {
    setCurrentIndex(0);
    setSelected(null);
    setPhase('answering');
    setAttempts([]);
    questionStartRef.current = Date.now();
    setSessionKey((k) => k + 1);
  }, []);

  const score = attempts.filter((a) => a.is_correct).length;

  return {
    questions,
    currentIndex,
    current,
    phase,
    selected,
    attempts,
    score,
    selectAnswer,
    next,
    finish,
    restart,
  };
}

'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import { type ChordQuizAttemptInput, QUIZ_SESSION_LENGTH } from '@/schemas/ChordQuizAttemptSchema';
import { ALL_CHORD_NAMES, CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { heartsLeft } from '@/lib/services/chord-quiz-progress.helpers';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { ChordQuizModeToggle, type QuizMode } from './ChordQuiz.ModeToggle';
import { ChordQuizSkeleton } from './ChordQuiz.Skeleton';
import { ChordQuizQuestion } from './ChordQuiz.Question';
import { ChordQuizResults } from './ChordQuiz.Results';
import { ChordQuizTopBar } from './ChordQuiz.TopBar';
import { useChordQuiz } from './useChordQuiz';

type SubmitState = 'idle' | 'submitting' | 'saved' | 'error';

interface ChordQuizProps {
  /** Chord IDs due for SRS review. When non-empty a Review Mode toggle is shown. */
  dueChordIds?: string[];
  /** Teacher-assigned drill (ASG-4): a fixed chord set. The score is stamped back
   *  onto the assignment on completion. Takes precedence over review/random. */
  drill?: { assignmentId: string; chordIds: string[] };
  /** Current day streak, and whether a session was already played today. */
  streak?: number;
  hasPlayedToday?: boolean;
  /** Mode to start in (`?mode=review`). Without it: review when chords are due. */
  initialMode?: QuizMode;
}

export function ChordQuiz({
  dueChordIds = [],
  drill,
  streak = 0,
  hasPlayedToday = false,
  initialMode,
}: ChordQuizProps) {
  const t = useTranslations('Skills');
  const [mode, setMode] = useState<QuizMode>(
    initialMode ?? (dueChordIds.length > 0 ? 'review' : 'random')
  );
  const [submitState, setSubmitState] = useState<SubmitState>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittedRef = useRef(false);
  // Frozen per session: saving revalidates the page, which would otherwise
  // re-render the summary with the already-updated streak.
  const [start, setStart] = useState({ streak, hasPlayedToday });

  const drillPool = useMemo(
    () => (drill ? CHORD_VOICINGS.filter((v) => drill.chordIds.includes(v.id)) : undefined),
    [drill]
  );
  const reviewPool = useMemo(
    () => CHORD_VOICINGS.filter((v) => dueChordIds.includes(v.id)),
    [dueChordIds]
  );

  const isEmptyDrill = !!drill && drillPool?.length === 0;
  const activePool = drill
    ? drillPool
    : mode === 'review' && reviewPool.length > 0
      ? reviewPool
      : undefined;
  // A drill asks every chord the teacher picked, however many (at most 30).
  const questionCount =
    drillPool?.length ?? Math.min(activePool?.length ?? QUIZ_SESSION_LENGTH, QUIZ_SESSION_LENGTH);

  // A drill or a review draws distractors from the whole library, so a round of
  // fewer than 4 chords still has enough plausible wrong answers.
  const quiz = useChordQuiz({
    questionCount,
    pool: activePool,
    distractorNames: activePool ? ALL_CHORD_NAMES : undefined,
  });

  const submitSession = useCallback(
    (attempts: ChordQuizAttemptInput[]) => {
      if (submittedRef.current || attempts.length === 0) return;
      submittedRef.current = true;
      setSubmitState('submitting');
      setSubmitError(null);

      submitChordQuizSession(attempts, drill?.assignmentId)
        .then((result) => {
          setSubmitState('error' in result ? 'error' : 'saved');
          if ('error' in result) setSubmitError(result.error);
        })
        // What was thrown is not for the student: in production React replaces a
        // server action's error with an English note of its own.
        .catch(() => setSubmitState('error'));
    },
    [drill?.assignmentId]
  );

  // Hearts run out only in free play: a teacher's drill is scored on every chord.
  const hearts = heartsLeft(quiz.attempts.filter((a) => !a.is_correct).length);
  const isOutOfHearts = !drill && hearts === 0;

  const handleNext = useCallback(() => {
    const isLast = quiz.currentIndex + 1 >= quiz.questions.length;
    if (isOutOfHearts) quiz.finish();
    else quiz.next();
    if (isLast || isOutOfHearts) submitSession(quiz.attempts);
  }, [quiz, submitSession, isOutOfHearts]);

  const handleRestart = useCallback(() => {
    setStart({ streak, hasPlayedToday });
    submittedRef.current = false;
    setSubmitState('idle');
    setSubmitError(null);
    quiz.restart();
  }, [quiz, streak, hasPlayedToday]);

  const handleModeChange = useCallback(
    (next: QuizMode) => {
      setMode(next);
      submittedRef.current = false;
      setSubmitState('idle');
      setSubmitError(null);
      quiz.restart();
    },
    [quiz]
  );

  const closeHref = drill ? `/dashboard/assignments/${drill.assignmentId}` : '/dashboard/skills';
  const progress = quiz.questions.length
    ? ((quiz.currentIndex + (quiz.phase === 'answering' ? 0 : 1)) / quiz.questions.length) * 100
    : 0;

  return (
    <section className="min-h-full bg-[var(--ivory)] text-[13px] text-[var(--ink)]">
      <ChordQuizTopBar
        closeHref={closeHref}
        closeLabel={t('quizClose')}
        progress={quiz.phase === 'finished' ? 100 : progress}
        hearts={drill ? undefined : hearts}
        heartsLabel={drill ? undefined : t('quizHeartsLeft', { count: hearts })}
        streak={start.streak}
        streakLabel={t('streakLabel', { count: start.streak })}
      />

      <div className="mx-auto max-w-5xl px-4 pt-6 pb-28 md:px-10 md:pt-12 md:pb-16">
        {drill && <p className="mb-5 text-[13px] text-[var(--ink-3)]">{t('quizSubtitleDrill')}</p>}
        {isEmptyDrill && (
          <p role="status" className="mb-5 text-[13px] text-[var(--ink-3)]">
            {t('quizEmptyDrill')}
          </p>
        )}

        {!drill && dueChordIds.length > 0 && quiz.phase !== 'finished' && (
          <ChordQuizModeToggle
            mode={mode}
            dueCount={dueChordIds.length}
            onChange={handleModeChange}
          />
        )}

        {isEmptyDrill && (
          <Link href={closeHref} className={buttonVariants({ size: 'lg' })}>
            {t('resultsBackToAssignmentButton')}
          </Link>
        )}

        {!isEmptyDrill && quiz.phase !== 'finished' && !quiz.current && <ChordQuizSkeleton />}

        {quiz.phase !== 'finished' && quiz.current && (
          <ChordQuizQuestion
            question={quiz.current}
            questionNumber={quiz.currentIndex + 1}
            totalQuestions={quiz.questions.length}
            selected={quiz.selected}
            revealed={quiz.phase === 'reveal'}
            onSelect={quiz.selectAnswer}
            onNext={handleNext}
          />
        )}

        {quiz.phase === 'finished' && (
          <ChordQuizResults
            questions={quiz.questions}
            attempts={quiz.attempts}
            score={quiz.score}
            submitState={submitState}
            submitError={submitError}
            onRestart={handleRestart}
            continueHref={closeHref}
            backHref={drill ? closeHref : undefined}
            streakBefore={start.streak}
            isFirstToday={!start.hasPlayedToday}
            isOutOfHearts={isOutOfHearts && quiz.attempts.length < quiz.questions.length}
          />
        )}
      </div>
    </section>
  );
}

'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { AttendanceOutcome } from '@/schemas/LessonAttendanceSchema';

import { AttendanceReviewActions } from './AttendanceReview.Actions';
import { attendanceAnswer } from './attendance.helpers';
import { useHasStarted } from './useHasStarted';

type Props = {
  lessonId: string;
  status: string;
  isAbsenceBillable: boolean;
  scheduledAt: string;
  /** The viewer runs billing, so a missed lesson can be counted. */
  canCount: boolean;
  /** The clock of the server render, so both sides draw the same first frame. */
  renderedAt: number;
};

const ANSWER_KEYS = {
  held: 'attendanceHeld',
  not_held: 'attendanceNotHeld',
  not_held_billable: 'attendanceNotHeldCounted',
} as const;

const Choice = ({
  lessonId,
  canCount,
  from,
  onDone,
}: {
  lessonId: string;
  canCount: boolean;
  from: AttendanceOutcome | null;
  onDone: () => void;
}) => {
  const t = useTranslations('Calendar');
  const labels = {
    held: t('attendanceHeld'),
    notHeld: t('attendanceNotHeld'),
    ...(canCount ? { notHeldBillable: t('attendanceNotHeldBillable') } : {}),
    failed: t('attendanceFailed'),
    ended: t('attendanceEnded'),
    keep: t('attendanceKeep'),
  };
  return (
    <div className="w-full md:max-w-[440px]">
      <AttendanceReviewActions
        lessonId={lessonId}
        labels={labels}
        from={from ?? undefined}
        onSaved={onDone}
        onKeep={from ? onDone : undefined}
      />
    </div>
  );
};

/**
 * Moves the focus to the section once what it shows has changed: the pressed
 * button is gone by then, and the keyboard would start from the top of the page.
 */
const useFocusAfter = (shown: string) => {
  const sectionRef = useRef<HTMLElement>(null);
  const isDue = useRef(false);
  useEffect(() => {
    if (!isDue.current) return;
    isDue.current = false;
    sectionRef.current?.focus();
  }, [shown]);
  return { sectionRef, focusNext: () => void (isDue.current = true) };
};

/**
 * "Did the lesson take place?" on the lesson page, for staff. Once the lesson has
 * started it asks, then shows the answer and lets the teacher change it. A lesson
 * still to come is moved or cancelled in the edit form.
 */
export const LessonAttendance = (props: Props) => {
  const { lessonId, canCount } = props;
  const t = useTranslations('Calendar');
  const hasStarted = useHasStarted(props.scheduledAt, props.renderedAt);
  const [isChanging, setIsChanging] = useState(false);
  const textId = useId();
  const answer = attendanceAnswer(props.status, props.isAbsenceBillable);

  // Counting is the admin's answer: who cannot give it cannot take it back either.
  const canChange = canCount || answer !== 'not_held_billable';

  const { sectionRef, focusNext } = useFocusAfter(`${answer} ${isChanging}`);

  if (!hasStarted) return null;

  const setChanging = (next: boolean) => {
    focusNext();
    setIsChanging(next);
  };

  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby={textId}
      data-testid="lesson-attendance"
      className="mb-4 flex flex-col gap-2.5 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-4 py-3 outline-none md:flex-row md:flex-wrap md:items-center md:justify-between"
    >
      <p id={textId} className="m-0 text-[13px] text-[var(--ink-3)]">
        {t('attendanceQuestion')}{' '}
        {answer && (
          <b className="font-semibold text-[var(--ink)]" data-testid="attendance-answer">
            {t(ANSWER_KEYS[answer])}
          </b>
        )}
      </p>
      {(!answer || (isChanging && canChange)) && (
        <Choice {...{ lessonId, canCount }} from={answer} onDone={() => setChanging(false)} />
      )}
      {answer && canChange && !isChanging && (
        <Button
          size="sm"
          variant="ghost"
          className="max-md:w-full"
          onClick={() => setChanging(true)}
          data-testid="attendance-change"
        >
          {t('attendanceChange')}
        </Button>
      )}
    </section>
  );
};

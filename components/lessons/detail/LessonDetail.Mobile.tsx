import type { ReactNode } from 'react';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { LessonStatusPill } from '@/components/lessons/LessonPrimitives';
import { formatLessonClockShort } from '@/components/lessons/lesson-format.helpers';
import type {
  ContinuityLesson,
  LessonAssignment,
  LessonDetail,
  LessonHistoryEntry,
} from '@/lib/services/lesson-detail-queries';
import { lessonStatusColour, lessonStatusLabel } from '@/lib/services/lessons-queries';
import type { SongOption } from '@/lib/services/lesson-form-data';
import type { LessonTranscript } from '@/lib/services/lesson-transcript-queries';
import { cn } from '@/lib/utils';

import { LessonAddSong } from './LessonDetail.AddSong';
import { LessonAddAssignmentLink } from './LessonDetail.Assignments';
import { LessonContinuityCard } from './LessonDetail.Continuity';
import { MobileActions } from './LessonDetail.MobileActions';
import { LessonMobileMenu } from './LessonDetail.MobileMenu';
import {
  CounterpartCard,
  MobileSection,
  mobileCardClass,
  mobileMono,
} from './LessonDetail.MobileParts';
import { MobileAssignmentRow } from './LessonDetail.MobileRows';
import { MobileSong } from './LessonDetail.MobileSong';
import { LessonNotesCard } from './LessonDetail.Notes';
import { LessonTranscriptCard } from './LessonDetail.Transcript';
import { LessonTranscriptDraftCard } from './LessonDetail.TranscriptDraft';

type Props = {
  lesson: LessonDetail;
  canEdit: boolean;
  assignments: LessonAssignment[];
  counterpartDisplay: string;
  /** The viewer is the lesson's student: an unclosed past lesson is not "overdue" to them. */
  isStudentView?: boolean;
  /** Song library for "+ Add song" (staff only; empty for students). */
  library?: SongOption[];
  /** Already gated by the parent: non-null only for teacher/admin. */
  transcript?: LessonTranscript | null;
  /** Change log for the "⋯" menu (staff only; empty for students). */
  history?: LessonHistoryEntry[];
  /** `null` leaves the earlier lessons out. */
  continuity?: ContinuityLesson[] | null;
  counterpartFirstName?: string;
  /** "Did the lesson take place?", under the status (staff only). */
  attendance?: ReactNode;
  /** Rendered after the sections, above the sticky bar (the summary card). */
  children?: ReactNode;
};

/** `Users.skillLevel*` per stored level; an unknown level shows as stored. */
const LEVEL_KEYS: Record<string, string> = {
  beginner: 'skillLevelBeginner',
  intermediate: 'skillLevelIntermediate',
  advanced: 'skillLevelAdvanced',
};

const emptyLineClass = 'm-0 px-3.5 py-3 text-[13px] text-[var(--ink-4)]';

/**
 * Phone lesson detail, design v2 1d/1e: "← Lessons · #n" with the "⋯" menu,
 * title, status and time, the student, songs with stage buttons and notes,
 * lesson notes, assignments, earlier lessons, and (staff) a sticky "+ Song"
 * bar. The student gets the same page read-only. Songs and
 * Assignments always render, with an empty line and, for staff, the add control.
 */
export async function LessonDetailMobile({
  lesson,
  canEdit,
  assignments,
  counterpartDisplay,
  isStudentView = false,
  library = [],
  transcript = null,
  history = [],
  continuity = [],
  counterpartFirstName = counterpartDisplay,
  attendance,
  children,
}: Props) {
  const [t, tUsers] = await Promise.all([getTranslations('Lessons'), getTranslations('Users')]);
  const locale = await getLocale();
  const levelKey = lesson.studentLevel ? LEVEL_KEYS[lesson.studentLevel.toLowerCase()] : null;
  const levelLabel = levelKey ? tUsers(levelKey) : lesson.studentLevel;
  const time = [
    formatLessonClockShort(lesson.scheduledAt, locale),
    lesson.durationMinutes ? `${lesson.durationMinutes}m` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const songIds = lesson.songs.map((s) => s.songId);

  return (
    <div className="pb-2">
      <div className="flex items-start gap-3 pt-1 pb-3">
        <div className="min-w-0 flex-1">
          <Link
            href="/dashboard/lessons"
            aria-label={t('mobileBack')}
            className={cn(mobileMono, 'ui-tap -ml-1 inline-flex gap-1.5 px-1 no-underline')}
          >
            <span aria-hidden="true">←</span>
            <span>{t('title')}</span>
            {lesson.lessonTeacherNumber != null && (
              <>
                <span aria-hidden="true">·</span>
                <span>{t('mobileLessonNumber', { number: lesson.lessonTeacherNumber })}</span>
              </>
            )}
          </Link>
          <h1
            className={cn(
              'm-0 font-[family-name:var(--serif)] text-[22px] font-normal leading-[1.15] tracking-[-0.02em]',
              lesson.title ? 'text-[var(--ink)]' : 'italic text-[var(--ink-4)]'
            )}
          >
            {lesson.title ?? t('untitledLesson')}
          </h1>
        </div>
        {canEdit && <LessonMobileMenu lessonId={lesson.id} history={history} />}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <LessonStatusPill
          label={lessonStatusLabel(lesson.status, t, lesson.scheduledAt, isStudentView)}
          colour={lessonStatusColour(lesson.status, lesson.scheduledAt, isStudentView)}
        />
        <span className={mobileMono}>{time}</span>
      </div>

      {attendance}

      <div className="mb-4">
        <CounterpartCard
          lesson={lesson}
          canEdit={canEdit}
          counterpartDisplay={counterpartDisplay}
          levelLabel={levelLabel}
        />
      </div>

      <MobileSection
        title={t('mobileSongs')}
        count={lesson.songs.length}
        action={
          canEdit && library.length > 0 && lesson.songs.length === 0 ? (
            <LessonAddSong lessonId={lesson.id} currentIds={songIds} library={library} />
          ) : undefined
        }
      >
        {lesson.songs.length === 0 ? (
          <p className={cn(mobileCardClass, emptyLineClass)}>{t('noSongsAttached')}</p>
        ) : (
          lesson.songs.map((s) => (
            <MobileSong
              key={s.songId}
              s={s}
              lessonId={lesson.id}
              studentId={lesson.studentId}
              canEdit={canEdit}
            />
          ))
        )}
      </MobileSection>

      <div className="mb-4">
        <LessonNotesCard notes={lesson.notes} lessonId={lesson.id} canEdit={canEdit} />
      </div>

      {transcript && (
        <div className="mb-4 flex flex-col gap-4">
          <LessonTranscriptDraftCard lessonId={lesson.id} draft={transcript.draft} />
          <LessonTranscriptCard transcript={transcript} />
        </div>
      )}

      <MobileSection
        title={t('mobileAssignments')}
        count={assignments.length}
        action={canEdit ? <LessonAddAssignmentLink lessonId={lesson.id} /> : undefined}
      >
        {assignments.length === 0 ? (
          <p className={cn(mobileCardClass, emptyLineClass)}>{t('noHomework')}</p>
        ) : (
          <div className={cn(mobileCardClass, 'px-3.5')}>
            {assignments.map((a, i) => (
              <MobileAssignmentRow
                key={a.id}
                a={a}
                isFirst={i === 0}
                locale={locale}
                dueLabel={(date) => t('mobileDue', { date })}
              />
            ))}
          </div>
        )}
      </MobileSection>

      {continuity && (
        <LessonContinuityCard lessons={continuity} counterpartFirstName={counterpartFirstName} />
      )}

      {children && <div className="mt-4">{children}</div>}

      {canEdit && <MobileActions lessonId={lesson.id} currentSongIds={songIds} library={library} />}
    </div>
  );
}

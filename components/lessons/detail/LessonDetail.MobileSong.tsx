import Link from 'next/link';

import type { LessonDetail } from '@/lib/services/lesson-detail-queries';

import { mobileCardClass, mobileMono } from './LessonDetail.MobileParts';
import { MobileSongNote } from './LessonDetail.MobileSongNote';
import { MobileSongStage } from './LessonDetail.MobileSongStage';
import { LessonSongAssign } from './LessonDetail.SongAssign';
import { LessonSongStepper } from './LessonDetail.SongStepper';

/**
 * One song on the phone: key tile, title, stage, note. Staff get "← Stage /
 * Stage →", an editable note and "+ Assign"; the student gets the read-only
 * bar with the stage name and the note as text.
 */
export const MobileSong = ({
  s,
  lessonId,
  studentId,
  canEdit,
}: {
  s: LessonDetail['songs'][number];
  lessonId: string;
  studentId: string;
  canEdit: boolean;
}) => (
  <div className={`${mobileCardClass} mb-2 p-3.5`}>
    <div className="flex items-center gap-2.5">
      <Link
        href={`/dashboard/songs/${s.songId}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-inherit no-underline"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-gradient-to-br from-[var(--gold-dim)] to-[var(--gold-2)] font-[family-name:var(--serif)] text-xs font-medium text-[var(--on-accent)]">
          {s.key ?? '—'}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-[family-name:var(--serif)] text-[15px] font-medium italic">
            {s.title}
          </span>
          {s.author && <span className={`${mobileMono} block`}>{s.author}</span>}
        </span>
      </Link>
      {canEdit && (
        <LessonSongAssign
          lessonId={lessonId}
          songId={s.songId}
          songTitle={s.title}
          studentId={studentId}
        />
      )}
    </div>
    {canEdit ? (
      <MobileSongStage
        lessonId={lessonId}
        songId={s.songId}
        songTitle={s.title}
        initialStatus={s.status}
      />
    ) : (
      <div className="mt-3">
        <LessonSongStepper
          lessonId={lessonId}
          songId={s.songId}
          initialStatus={s.status}
          readOnly
        />
      </div>
    )}
    <MobileSongNote lessonId={lessonId} songId={s.songId} initialNote={s.notes} canEdit={canEdit} />
  </div>
);

import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import type { LessonDetail, SongHistoryEntry } from '@/lib/services/lesson-detail-queries';
import type { SongOption } from '@/lib/services/lesson-form-data';

import { LessonAddSong } from './LessonDetail.AddSong';
import { LessonSongAssign } from './LessonDetail.SongAssign';
import { LessonSongNotes } from './LessonDetail.SongNotes';
import { LessonSongStepper } from './LessonDetail.SongStepper';
import { Card, CardHeader } from './LessonDetailPrimitives';
import { lessonMono, lessonSerif } from './lesson-detail.styles';

type SongRow = LessonDetail['songs'][number];

const SongEntry = ({
  song,
  lesson,
  canEdit,
  history,
  keyLabel,
}: {
  song: SongRow;
  lesson: LessonDetail;
  canEdit: boolean;
  history: SongHistoryEntry[];
  keyLabel: string | null;
}) => {
  const meta = [song.author, song.releaseYear, keyLabel].filter(Boolean).join(' · ');
  return (
    <div className="flex flex-wrap items-start gap-x-3.5 gap-y-3 border-t border-[var(--rule-2)] px-6 py-4">
      <div
        aria-hidden="true"
        className={`${lessonMono} grid size-10 shrink-0 place-items-center rounded-[9px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[13px] font-semibold text-[var(--gold-2)]`}
      >
        {song.key ?? '·'}
      </div>
      <div className="min-w-0 flex-1">
        <Link
          href={`/dashboard/songs/${song.songId}`}
          className={`${lessonSerif} text-[17px] font-medium italic tracking-[-0.01em] text-inherit no-underline hover:underline`}
        >
          {song.title}
        </Link>
        {meta && <div className="mt-0.5 text-xs text-[var(--ink-4)]">{meta}</div>}
      </div>
      {canEdit && (
        <LessonSongAssign
          lessonId={lesson.id}
          songId={song.songId}
          songTitle={song.title}
          studentId={lesson.studentId}
        />
      )}
      <div className="w-full">
        <LessonSongStepper
          lessonId={lesson.id}
          songId={song.songId}
          initialStatus={song.status}
          readOnly={!canEdit}
        />
      </div>
      <LessonSongNotes
        lessonId={lesson.id}
        songId={song.songId}
        initialNote={song.notes}
        history={history}
        canEdit={canEdit}
      />
    </div>
  );
};

/** Claude Design "Repertuar / Utwory · N" card. */
export const LessonSongsCard = async ({
  lesson,
  canEdit,
  songHistory,
  library,
}: {
  lesson: LessonDetail;
  canEdit: boolean;
  songHistory: Record<string, SongHistoryEntry[]>;
  library: SongOption[];
}) => {
  const t = await getTranslations('Lessons');
  return (
    <Card>
      <CardHeader
        eyebrow={t('repertoireEyebrow')}
        title={
          <>
            {t('songsTitle')}{' '}
            <span className="text-sm font-normal text-[var(--ink-4)]">· {lesson.songs.length}</span>
          </>
        }
        action={
          canEdit ? (
            <LessonAddSong
              lessonId={lesson.id}
              currentIds={lesson.songs.map((s) => s.songId)}
              library={library}
            />
          ) : undefined
        }
      />
      {lesson.songs.length > 0 && (
        // The status is the one set in this lesson, not the song's stage today (#3751).
        <p className="m-0 px-6 pt-1 text-xs italic text-[var(--ink-4)]">
          {t('songsStatusAsOfLesson')}
        </p>
      )}
      {lesson.songs.length === 0 && (
        <div className="px-6 pb-6 pt-2 text-sm text-[var(--ink-4)]">{t('noSongsAttached')}</div>
      )}
      {lesson.songs.map((song) => (
        <SongEntry
          key={song.songId}
          song={song}
          lesson={lesson}
          canEdit={canEdit}
          history={songHistory[song.songId] ?? []}
          keyLabel={song.key ? t('songKey', { key: song.key }) : null}
        />
      ))}
    </Card>
  );
};

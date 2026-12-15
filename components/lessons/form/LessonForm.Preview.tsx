'use client';

import { useLocale, useTranslations } from 'next-intl';

import { FormAvatar } from '@/components/shared/FormAvatar';
import type { LessonFormat } from '@/schemas/LessonSchema';
import type { SongOption, StudentOption } from '@/lib/services/lesson-form-data';
import { formatLessonMoment } from './lesson-form.helpers';

type Props = {
  student?: StudentOption;
  studentEmail: string;
  scheduledLocal: string;
  durationMinutes: number;
  format: LessonFormat;
  /** Weekly lesson count; null = one-off; undefined (edit mode) hides the row. */
  repeatWeeks?: number | null;
  songs: SongOption[];
  songIds: string[];
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-3 text-xs">
    <span className="text-[var(--ink-4)]">{label}</span>
    <span className="text-right text-[var(--ink-2)]">{children}</span>
  </div>
);

/** Live-preview sidebar content for the lesson form: who, when, format, songs. */
export const LessonFormPreview = ({
  student,
  studentEmail,
  scheduledLocal,
  durationMinutes,
  format,
  repeatWeeks,
  songs,
  songIds,
}: Props) => {
  const t = useTranslations('Lessons');
  const locale = useLocale();
  const name = student?.name ?? (studentEmail || t('previewNewLesson'));
  const selectedSongs = songIds
    .map((id) => songs.find((song) => song.id === id))
    .filter((song): song is SongOption => Boolean(song));
  const moment = formatLessonMoment(scheduledLocal, locale) ?? t('pickDateTime');

  return (
    <>
      <div className="mb-3.5 flex items-center gap-2.5">
        <FormAvatar
          name={student?.name ?? null}
          email={student?.email ?? studentEmail}
          color={student?.color}
          size={36}
        />
        <div className="min-w-0">
          <div className="truncate font-[family-name:var(--serif)] text-base font-medium">
            {name}
          </div>
          <div className="text-xs text-[var(--ink-3)]">
            {moment} · {t('minutesUnit', { minutes: durationMinutes })}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-[var(--rule)] pt-3">
        <Row label={t('formatLabel')}>
          {format === 'video' ? t('formatVideoCall') : t('formatInPerson')}
        </Row>
        {repeatWeeks !== undefined && (
          <Row label={t('repeatsLabel')}>
            {repeatWeeks === null
              ? t('previewRepeatOnce')
              : t('previewRepeatWeekly', { weeks: repeatWeeks })}
          </Row>
        )}
        <Row label={t('songsTitle')}>{selectedSongs.length}</Row>
      </div>
      {selectedSongs.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5 border-t border-[var(--rule)] pt-3">
          {selectedSongs.map((song) => (
            <div key={song.id} className="font-[family-name:var(--serif)] text-xs italic">
              {song.title}
            </div>
          ))}
        </div>
      )}
    </>
  );
};

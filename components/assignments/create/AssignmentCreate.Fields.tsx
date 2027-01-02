'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { SongSelect } from '@/components/songs/song-picker';
import { Input } from '@/components/ui/input';
import { FieldMessage, Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { SongOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';

import { DESCRIPTION_MAX, SELECT_CLASS } from './assignment-form.constants';

/** The counter appears when the text gets near the limit. */
const COUNTER_FROM = DESCRIPTION_MAX * 0.9;

type TaskProps = {
  value: string;
  error?: string;
  /** Rendered under the text (the AI generator and its proposal). */
  extra?: ReactNode;
  onChange: (v: string) => void;
};

/** What the student has to do. */
export const AssignmentTaskField = ({ value, error, extra, onChange }: TaskProps) => {
  const t = useTranslations('Assignments');
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="assignment-notes">{t('createFormWhatLabel')}</Label>
      <Textarea
        id="assignment-notes"
        className="min-h-28"
        maxLength={DESCRIPTION_MAX}
        value={value}
        placeholder={t('createFormTitlePlaceholder')}
        aria-invalid={Boolean(error)}
        aria-describedby="assignment-notes-hint"
        onChange={(e) => onChange(e.target.value)}
      />
      <div id="assignment-notes-hint" className="flex justify-between gap-3">
        <FieldMessage tone="error" className="mt-0" role="alert">
          {error}
        </FieldMessage>
        {value.length >= COUNTER_FROM && (
          <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
            {value.length} / {DESCRIPTION_MAX}
          </span>
        )}
      </div>
      {extra}
    </div>
  );
};

type SongProps = {
  songs: SongOption[];
  songId: string;
  hasError: boolean;
  onChange: (v: string) => void;
};

export const AssignmentSongField = ({ songs, songId, hasError, onChange }: SongProps) => {
  const t = useTranslations('Assignments');
  const song = songs.find((item) => item.id === songId);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="assignment-song">{t('createFormSongLabel')}</Label>
      <SongSelect
        id="assignment-song"
        songs={songs}
        value={songId}
        onChange={onChange}
        className={cn(
          SELECT_CLASS,
          'flex cursor-pointer items-center justify-between gap-2 text-left',
          !songId && 'text-muted-foreground',
          hasError && 'border-destructive'
        )}
      >
        <span className="truncate">
          {song
            ? `${song.title}${song.author ? ` — ${song.author}` : ''}`
            : t('createFormNoSongOption')}
        </span>
        <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
      </SongSelect>
    </div>
  );
};

type DueProps = {
  value: string;
  /** The date was filled in from the student's next lesson, not picked. */
  isNextLesson: boolean;
  studentCount: number;
  onChange: (v: string) => void;
};

export const AssignmentDueField = ({ value, isNextLesson, studentCount, onChange }: DueProps) => {
  const t = useTranslations('Assignments');
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="assignment-due">{t('createFormDueDateLabel')}</Label>
      <Input
        id="assignment-due"
        type="date"
        className="sm:w-60"
        value={value}
        aria-describedby={isNextLesson ? 'assignment-due-hint' : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {isNextLesson && (
        <FieldMessage id="assignment-due-hint" className="mt-0">
          {t('createFormDueNextLesson', { count: studentCount })}
        </FieldMessage>
      )}
    </div>
  );
};

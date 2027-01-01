'use client';

import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';

import { PracticeLogFormDuration } from './PracticeLogForm.Duration';
import { PracticeLogFormNotes } from './PracticeLogForm.Notes';
import { PracticeLogFormSong } from './PracticeLogForm.Song';
import { usePracticeLogForm } from './usePracticeLogForm';

export interface RepertoireSongOption {
  songId: string;
  title: string;
  author: string | null;
}

interface PracticeLogFormProps {
  songs: RepertoireSongOption[];
}

/** The log form (design v2 3a): song, BPM (with a song), duration, notes; errors under the field. */
export function PracticeLogForm({ songs }: PracticeLogFormProps) {
  const t = useTranslations('Practice');
  const form = usePracticeLogForm();

  return (
    <form onSubmit={form.submit} noValidate className="grid gap-4">
      <PracticeLogFormSong
        songs={songs}
        songId={form.songId}
        onSongChange={form.pickSong}
        bpm={form.bpm}
        onBpmChange={form.setBpm}
        error={form.errors.bpm}
      />
      <PracticeLogFormDuration
        value={form.duration}
        onChange={form.setDuration}
        hasError={!!form.errors.duration}
      />
      <PracticeLogFormNotes value={form.notes} onChange={form.setNotes} />

      {form.saveError && <FormAlert type="error" message={form.saveError} />}

      <Button type="submit" loading={form.isPending} className="w-full">
        {t('logButton')}
      </Button>
    </form>
  );
}

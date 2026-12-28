'use client';

import { useCallback, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { logPracticeSession } from '@/app/actions/practice';

import {
  buildPracticeInput,
  validatePracticeForm,
  type PracticeFormErrors,
  type PracticeFormValues,
} from './practice-form.helpers';

export const NO_SONG = '';

/** A session starts at 30 minutes, the most common preset, so "Log" works in one tap (#3752). */
export const DEFAULT_DURATION = 30;
const EMPTY: PracticeFormValues = {
  songId: NO_SONG,
  duration: DEFAULT_DURATION,
  bpm: '',
  notes: '',
};

/** The four fields; a new song clears the BPM, which only counts with a song. */
const useFields = () => {
  const [values, setValues] = useState<PracticeFormValues>(EMPTY);
  const set = useCallback(
    <K extends keyof PracticeFormValues>(key: K, value: PracticeFormValues[K]) =>
      setValues((prev) => ({ ...prev, [key]: value })),
    []
  );
  const pickSong = useCallback(
    (songId: string) => setValues((prev) => ({ ...prev, songId, bpm: '' })),
    []
  );
  const reset = useCallback(() => setValues(EMPTY), []);
  return { values, set, pickSong, reset };
};

/** State, validation and submit of the log form; fields reset after a successful save. */
export const usePracticeLogForm = () => {
  const t = useTranslations('Practice');
  const router = useRouter();
  const fields = useFields();
  const [errors, setErrors] = useState<PracticeFormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { values, reset } = fields;

  const submit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const found = validatePracticeForm(values);
      setErrors(found);
      setSaveError(null);
      if (Object.keys(found).length > 0) return;

      startTransition(async () => {
        // No answer at all (offline, a deploy in between) is a failed save too: without the
        // catch React replaces the page with the error screen and the typed note is gone.
        const result = await logPracticeSession(buildPracticeInput(values)).catch(() => ({
          error: t('saveError'),
        }));
        // The action's text is already Polish and fixed (#2897).
        if ('error' in result) {
          setSaveError(result.error || t('saveError'));
          return;
        }
        toast.success(t('loggedToast'));
        reset();
        router.refresh();
      });
    },
    [values, reset, router, t]
  );

  return {
    ...values,
    errors,
    saveError,
    isPending,
    pickSong: fields.pickSong,
    setDuration: (v: number | '') => fields.set('duration', v),
    setBpm: (v: number | '') => fields.set('bpm', v),
    setNotes: (v: string) => fields.set('notes', v),
    submit,
  };
};

export const MIN_DURATION = 1;
export const MAX_DURATION = 480;
export const MIN_BPM = 20;
export const MAX_BPM = 300;
export const MAX_NOTES = 500;

export type PracticeFormValues = {
  songId: string;
  duration: number | '';
  bpm: number | '';
  notes: string;
};

/** Keys of `Practice.*` messages, one per invalid field. */
export type PracticeFormErrors = {
  duration?: 'durationError';
  bpm?: 'bpmError';
};

const isWhole = (n: number): boolean => Number.isInteger(n);

/**
 * Client-side validation of the log form, mirroring `PracticeSessionInputSchema`.
 * The BPM only counts with a song picked (it is not sent without one).
 */
export const validatePracticeForm = (values: PracticeFormValues): PracticeFormErrors => {
  const errors: PracticeFormErrors = {};
  const { duration, bpm } = values;

  if (
    typeof duration !== 'number' ||
    !isWhole(duration) ||
    duration < MIN_DURATION ||
    duration > MAX_DURATION
  ) {
    errors.duration = 'durationError';
  }
  if (values.songId && bpm !== '' && (!isWhole(bpm) || bpm < MIN_BPM || bpm > MAX_BPM)) {
    errors.bpm = 'bpmError';
  }
  return errors;
};

/** The payload of `logPracticeSession`: BPM only with a song, notes trimmed, empty parts left out. */
export const buildPracticeInput = (values: PracticeFormValues) => ({
  duration_minutes: Number(values.duration),
  ...(values.songId && { song_id: values.songId }),
  ...(values.songId && typeof values.bpm === 'number' && { bpm_practiced: values.bpm }),
  ...(values.notes.trim() && { notes: values.notes.trim() }),
});

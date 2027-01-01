import * as z from 'zod';

/**
 * Input schema for logging a practice session.
 * song_id is optional (student might practice general technique).
 * The messages are Polish: `logPracticeSession` returns them as the text the form shows (#2897).
 */
export const PracticeSessionInputSchema = z.object({
  song_id: z.string().uuid('Nieprawidłowy utwór').optional(),
  duration_minutes: z
    .number()
    .int('Czas musi być liczbą całkowitą')
    .min(1, 'Czas musi wynosić co najmniej 1 minutę')
    .max(480, 'Czas nie może przekraczać 8 godzin'),
  bpm_practiced: z
    .number()
    .int('Tempo (BPM) musi być liczbą całkowitą')
    .min(20, 'Tempo (BPM) musi wynosić co najmniej 20')
    .max(300, 'Tempo (BPM) nie może przekraczać 300')
    .optional(),
  notes: z.string().max(500, 'Notatka może mieć najwyżej 500 znaków').optional(),
});

export type PracticeSessionInput = z.infer<typeof PracticeSessionInputSchema>;

/** Quick-pick duration presets in minutes */
export const DURATION_PRESETS = [10, 15, 20, 30, 45, 60] as const;

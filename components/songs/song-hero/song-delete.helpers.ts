/** Answers of `soft_delete_song_with_cascade` a teacher can meet here, and what the dialog says. */
const REFUSALS = {
  'Cannot delete song with active lesson assignments': 'deleteInLesson',
  'Another teacher uses this song': 'deleteUsedByOthers',
} as const;

export type SongDeleteMessageKey = (typeof REFUSALS)[keyof typeof REFUSALS] | 'deleteFailed';

export const songDeleteMessageKey = (error: string): SongDeleteMessageKey =>
  REFUSALS[error as keyof typeof REFUSALS] ?? 'deleteFailed';

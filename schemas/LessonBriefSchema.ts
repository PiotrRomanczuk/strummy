import * as z from 'zod';

/**
 * Query of `GET /api/lessons/brief` — the teacher's crib sheet about one
 * student, read just before a lesson (the Mac lesson reminder asks for it
 * with the student's email from the calendar event's guests).
 */
export const LessonBriefQuerySchema = z.object({
  student_email: z.string().trim().email(),
  /** The upcoming lesson's start; "previous lesson" = the last one before it. Default: now. */
  at: z.string().datetime({ offset: true }).optional(),
});

export type LessonBriefQuery = z.infer<typeof LessonBriefQuerySchema>;

export type BriefSong = {
  title: string;
  author: string | null;
  status: string;
  notes: string | null;
};

export type BriefPreviousLesson = {
  id: string;
  scheduled_at: string;
  title: string | null;
  notes: string | null;
  summary: string | null;
  songs: BriefSong[];
};

export type BriefAssignment = {
  title: string | null;
  status: string;
  due_date: string | null;
  song_title: string | null;
};

export type BriefPracticeSong = {
  title: string;
  minutes: number;
  sessions: number;
  max_bpm: number | null;
};

export type BriefPractice = {
  /** Start of the counted window: the previous lesson, else 14 days before `at`. */
  since: string;
  sessions: number;
  minutes: number;
  songs: BriefPracticeSong[];
};

export type BriefSongProgress = {
  song_title: string;
  part_label: string | null;
  tempo_percent: number | null;
  marked_at: string;
};

export type LessonBrief = {
  student: { id: string; name: string | null };
  at: string;
  previous_lesson: BriefPreviousLesson | null;
  open_assignments: BriefAssignment[];
  practice: BriefPractice;
  song_progress: BriefSongProgress[];
  private_notes: string | null;
};

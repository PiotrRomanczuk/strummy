import type { Database } from '@/types/database.types';

type Enums = Database['public']['Enums'];

export type ExportedLesson = {
  id: string;
  title: string | null;
  scheduled_at: string;
  status: Enums['lesson_status'];
  notes: string | null;
  songs: { title: string; author: string | null; status: Enums['lesson_song_status'] }[];
};

export type ExportedSong = {
  id: string;
  title: string;
  author: string | null;
  level: string | null;
  key: string | null;
  status: Enums['song_progress_status'];
};

/** What the student export carries, in every format. */
export type StudentExport = {
  student: { full_name: string; email: string | null; created_at: string };
  /** Newest first. */
  lessons: ExportedLesson[];
  /** The songs in the student's repertoire now, by title. */
  songs: ExportedSong[];
};

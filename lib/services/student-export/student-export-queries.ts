import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database.types';

import type { ExportedLesson, ExportedSong, StudentExport } from './student-export.types';

type Client = SupabaseClient<Database>;

async function loadLessons(client: Client, studentId: string): Promise<ExportedLesson[]> {
  const { data, error } = await client
    .from('lessons')
    .select('id, title, scheduled_at, status, notes, lesson_songs(status, songs(title, author))')
    .eq('student_id', studentId)
    .is('deleted_at', null)
    .order('scheduled_at', { ascending: false });
  if (error) throw error;
  return data.map(({ lesson_songs, ...lesson }) => ({
    ...lesson,
    // A song the caller cannot open comes back as null.
    songs: lesson_songs.flatMap(({ status, songs }) => (songs ? [{ ...songs, status }] : [])),
  }));
}

async function loadSongs(client: Client, studentId: string): Promise<ExportedSong[]> {
  const { data, error } = await client
    .from('student_repertoire')
    .select('current_status, songs(id, title, author, level, key)')
    .eq('student_id', studentId)
    .not('is_active', 'is', false);
  if (error) throw error;
  return data
    .flatMap(({ current_status, songs }) => (songs ? [{ ...songs, status: current_status }] : []))
    .sort((a, b) => a.title.localeCompare(b.title, 'pl'));
}

/**
 * A student's lessons and repertoire for the export, read with the caller's
 * client: RLS decides which rows they get. `null` when the caller has no such
 * profile. Throws when a read fails, so a failed read never becomes an empty
 * export.
 */
export async function loadStudentExport(
  client: Client,
  studentId: string
): Promise<StudentExport | null> {
  const { data: profile, error } = await client
    .from('profiles')
    .select('full_name, first_name, last_name, email, created_at')
    .eq('id', studentId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) return null;

  const [lessons, songs] = await Promise.all([
    loadLessons(client, studentId),
    loadSongs(client, studentId),
  ]);
  const { full_name, first_name, last_name, email, created_at } = profile;
  const name = full_name?.trim() || [first_name, last_name].filter(Boolean).join(' ').trim();
  return { student: { full_name: name, email, created_at }, lessons, songs };
}

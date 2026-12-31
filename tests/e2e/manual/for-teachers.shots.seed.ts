import { createOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken } from '../../helpers/purge';
import { insertRow } from '../../helpers/seed-rows';
import { adminClient } from '../../helpers/seed-ids';

/**
 * The sample studio behind the pictures on `/for-teachers`: one invented teacher
 * and student, Polish content, songs read from the dev library. Everything hangs
 * on two accounts whose addresses carry `run`, and goes with them.
 */

export type ShotStudio = {
  teacher: OwnAccount;
  student: OwnAccount;
  lessonId: string;
  assignmentId: string;
};

const SONGS = ['Knocking on Heavens Door', 'Ho Hey', 'Whisky', 'Tolerancja'];

function daysFromNow(days: number, hour = 17): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

async function person(run: number, tag: string, name: string, role: 'is_teacher' | 'is_student') {
  const account = await createOwnAccount(run, tag, { [role]: true });
  const { error } = await adminClient()
    .from('profiles')
    .update({ full_name: name, locale: 'pl' })
    .eq('id', account.profileId);
  if (error) throw new Error(`shot studio: name ${tag}: ${error.message}`);
  return account;
}

async function songIds(): Promise<string[]> {
  const { data, error } = await adminClient()
    .from('songs')
    .select('id, title')
    .in('title', SONGS)
    .is('deleted_at', null);
  if (error) throw new Error(`shot studio: songs: ${error.message}`);
  return SONGS.map((title) => {
    const song = data.find((row) => row.title === title);
    if (!song) throw new Error(`shot studio: no song "${title}" in the library`);
    return song.id as string;
  });
}

async function seedSongs(studentId: string, lessonId: string, songs: string[]): Promise<void> {
  const db = adminClient();
  const stages = ['started', 'remembered', 'mastered', 'to_learn'];
  for (const [index, songId] of songs.entries()) {
    const { error } = await db
      .from('student_repertoire')
      .upsert(
        { student_id: studentId, song_id: songId, current_status: stages[index], is_active: true },
        { onConflict: 'student_id,song_id' }
      );
    if (error) throw new Error(`shot studio: repertoire: ${error.message}`);
  }
  await insertRow(db, 'lesson_songs', {
    lesson_id: lessonId,
    song_id: songs[0],
    status: stages[0],
    notes: 'Zwrotka i refren. Zmiany akordów jeszcze się rwą.',
  });
}

export async function seedShotStudio(run: number): Promise<ShotStudio> {
  const db = adminClient();
  const teacher = await person(run, 'shots-teacher', 'Marek Przykładowy', 'is_teacher');
  const student = await person(run, 'shots-student', 'Ola Przykładowa', 'is_student');
  const pair = { teacher_id: teacher.profileId, student_id: student.profileId };

  const link = await db.from('teacher_student_links').insert({ ...pair, source: 'created' });
  if (link.error) throw new Error(`shot studio: link: ${link.error.message}`);

  const lessonId = await insertRow(db, 'lessons', {
    ...pair,
    title: 'Rytm i zmiany akordów',
    scheduled_at: daysFromNow(-1),
    status: 'COMPLETED',
    notes: 'Do ćwiczenia: zmiany G–D–Am, 10 minut dziennie.',
  });
  await insertRow(db, 'lessons', {
    ...pair,
    title: 'Refren ze śpiewem',
    scheduled_at: daysFromNow(6),
    status: 'SCHEDULED',
  });
  await seedSongs(student.profileId, lessonId, await songIds());

  await insertRow(db, 'assignments', {
    ...pair,
    lesson_id: lessonId,
    // Short: the student's home cuts a homework title after about a dozen letters.
    title: 'Rytm G–D–Am',
    description: '10 min dziennie',
    due_date: daysFromNow(5).slice(0, 10),
    status: 'in_progress',
  });
  const assignmentId = await insertRow(db, 'assignments', {
    ...pair,
    title: 'Refren Ho Hey ze śpiewem',
    description: 'Zaśpiewaj cały refren i nie przerywaj bicia.',
    due_date: daysFromNow(-2).slice(0, 10),
    status: 'completed',
  });

  return { teacher, student, lessonId, assignmentId };
}

export async function removeShotStudio(run: number, studio?: ShotStudio): Promise<void> {
  if (studio) {
    const db = adminClient();
    for (const table of ['assignments', 'lessons']) {
      const { error } = await db.from(table).delete().eq('student_id', studio.student.profileId);
      if (error) throw new Error(`shot studio: delete ${table}: ${error.message}`);
    }
  }
  await purgeAccountsByToken(run);
}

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

/** Title and author together: the dev library holds more than one row per title. */
const SONGS = [
  { title: 'Knocking on Heavens Door', author: "Guns N' Roses", stage: 'started' },
  { title: 'Ho Hey', author: 'The Lumineers', stage: 'remembered' },
  { title: 'Whisky', author: 'Dżem', stage: 'mastered' },
  { title: 'Tolerancja', author: 'Stanisław Soyka', stage: 'to_learn' },
];

/** Practice logged on the last days: song (index above), days ago, minutes. */
const PRACTICE = [
  [0, 1, 15],
  [1, 2, 20],
  [2, 3, 35],
  [0, 3, 10],
] as const;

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
    .select('id, title, author')
    .in(
      'title',
      SONGS.map((song) => song.title)
    )
    .is('deleted_at', null)
    .order('created_at')
    .order('id');
  if (error) throw new Error(`shot studio: songs: ${error.message}`);
  return SONGS.map(({ title, author }) => {
    const song = data.find((row) => row.title === title && row.author === author);
    if (!song) throw new Error(`shot studio: no song "${title}" by ${author} in the library`);
    return song.id as string;
  });
}

async function seedSongs(studentId: string, lessonId: string, songs: string[]): Promise<void> {
  const db = adminClient();
  for (const [index, songId] of songs.entries()) {
    const { error } = await db.from('student_repertoire').upsert(
      {
        student_id: studentId,
        song_id: songId,
        current_status: SONGS[index].stage,
        is_active: true,
      },
      { onConflict: 'student_id,song_id' }
    );
    if (error) throw new Error(`shot studio: repertoire: ${error.message}`);
  }
  const notes = [
    'Do ćwiczenia: zmiany G–D–Am, 10 minut dziennie.',
    'Do ćwiczenia: refren równym biciem, bez śpiewu.',
  ];
  for (const [index, note] of notes.entries()) {
    await insertRow(db, 'lesson_songs', {
      lesson_id: lessonId,
      song_id: songs[index],
      status: SONGS[index].stage,
      notes: note,
    });
  }
  // The database adds each session to the song's minutes.
  for (const [song, ago, minutes] of PRACTICE) {
    await insertRow(db, 'practice_sessions', {
      student_id: studentId,
      song_id: songs[song],
      duration_minutes: minutes,
      created_at: daysFromNow(-ago, 16),
    });
  }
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
  try {
    if (!studio) return;
    const db = adminClient();
    for (const table of ['assignments', 'lessons']) {
      const { error } = await db.from(table).delete().eq('student_id', studio.student.profileId);
      if (error) throw new Error(`shot studio: delete ${table}: ${error.message}`);
    }
  } finally {
    // The accounts go even when a row above could not be deleted.
    await purgeAccountsByToken(run);
  }
}

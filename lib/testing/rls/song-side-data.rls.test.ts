/**
 * What hangs on a song — the numbers measured from its recording, its card, its videos — is readable where the song
 * itself is: by staff for every song in the library, by a student for published songs and for the drafts given to
 * them, and by nobody once the song is deleted (the videos: by staff, who manage the files).
 */

import {
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

const SONGS = ['published', 'draft', 'draftInRepertoire', 'draftInLesson', 'deleted'] as const;
type Song = (typeof SONGS)[number];

describeIfRls('what hangs on a song is readable where the song is', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  const id = {} as Record<Song, string>;

  /** This suite's songs among the ids, by name. */
  const named = (ids: unknown[]) => SONGS.filter((song) => ids.includes(id[song]));

  const songsOf = async ({ client }: SeededUser) => {
    const { data, error } = await client.from('songs').select('id').in('id', Object.values(id));
    expect(error).toBeNull();
    return named((data ?? []).map((row) => row.id));
  };
  const numbersOf = async ({ client }: SeededUser) => {
    const { data, error } = await client
      .rpc('song_difficulty_metrics')
      .in('song_id', Object.values(id));
    expect(error).toBeNull();
    return named((data as { song_id: string }[]).map((row) => row.song_id));
  };
  const videosOf = async ({ client }: SeededUser) => {
    const { data, error } = await client
      .from('song_videos')
      .select('song_id')
      .in('song_id', Object.values(id));
    expect(error).toBeNull();
    return named((data ?? []).map((row) => row.song_id));
  };
  const cardsOf = async ({ client }: SeededUser) => {
    const open: Song[] = [];
    for (const song of SONGS) {
      const { data, error } = await client.rpc('song_card_for_student', { p_song_id: id[song] });
      expect(error).toBeNull();
      if (data) open.push(song);
    }
    return open;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'song-side-data');
    for (const song of SONGS) {
      id[song] = await fx.seedSong(`side-data-${song}`);
      if (song.startsWith('draft'))
        await updateRow(fx.service, 'songs', id[song], { is_draft: true });
      await seedRow(fx.service, 'song_videos', {
        song_id: id[song],
        google_drive_file_id: `rls-${id[song]}`,
        title: 'RLS video',
        filename: 'rls.mp4',
        mime_type: 'video/mp4',
        uploaded_by: fx.teacherA.userId,
      });
      const analysis = { metrics: { barre_share: 0, chords: 4 }, key: { tonic: 'G' } };
      const values = { song_id: id[song], tool: 'rls', source_url: 'https://youtu.be/x', analysis };
      const { error } = await fx.service.from('song_analyses').insert(values);
      if (error) throw new Error(`seed song_analyses failed: ${error.message}`);
    }
    for (const song of ['published', 'draftInRepertoire', 'deleted'] as const) {
      const entry = { student_id: fx.studentA1.id, song_id: id[song], assigned_by: fx.teacherA.id };
      await seedRow(fx.service, 'student_repertoire', entry);
    }
    const taught = { lesson_id: fx.lessonA.id, song_id: id.draftInLesson };
    await seedRow(fx.service, 'lesson_songs', taught);
    // The lesson also put it in the repertoire; here only the lesson should count.
    await fx.service.from('student_repertoire').delete().eq('song_id', id.draftInLesson);
    await updateRow(fx.service, 'songs', id.deleted, { deleted_at: new Date().toISOString() });
  }, 60_000);

  afterAll(async () => {
    // Videos, analyses, lesson links and repertoire go with the songs.
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  const LIBRARY = SONGS.filter((song) => song !== 'deleted');

  it.each([
    ['a teacher: the whole library', () => fx.teacherB, LIBRARY],
    ['the admin: the whole library', () => admin, LIBRARY],
    [
      'the student: published songs and the drafts given to them',
      () => fx.studentA1,
      ['published', 'draftInRepertoire', 'draftInLesson'],
    ],
    ['another student: published songs', () => fx.studentB1, ['published']],
  ])('numbers — %s', async (_who, reader, expected) => {
    expect(await numbersOf(reader())).toEqual(expected);
    // The rule in one line: no numbers without the song. (An admin also sees deleted songs.)
    expect(await songsOf(reader())).toEqual(expect.arrayContaining(await numbersOf(reader())));
  });

  it.each([
    ['a teacher: every song in the library', () => fx.teacherB, LIBRARY],
    [
      'the student: the songs in their repertoire',
      () => fx.studentA1,
      ['published', 'draftInRepertoire'],
    ],
    ['another student: none', () => fx.studentB1, []],
  ])('card — %s, never a deleted song', async (_who, reader, expected) => {
    expect(await cardsOf(reader())).toEqual(expected);
  });

  it.each([
    [
      'the student: the songs in their repertoire or lessons, not the deleted one',
      () => fx.studentA1,
      ['published', 'draftInRepertoire', 'draftInLesson'],
    ],
    ['another student: none', () => fx.studentB1, []],
    ['a teacher: every file, a deleted song included', () => fx.teacherB, [...SONGS]],
  ])('videos — %s', async (_who, reader, expected) => {
    expect(await videosOf(reader())).toEqual(expected);
  });
});

/**
 * The missing-links queue through the real server actions, under real sessions
 * (`actAs`), on the dev stack: paging with a total, saving a link or a
 * category, and undoing either. Every write is read back with the service role.
 *
 * @see app/actions/song-links.ts
 */
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { NO_RECORDING_CATEGORIES, type SongLinkUndo } from '@/schemas/SongLinkSchema';
import {
  getSongsMissingLink,
  markSongWithoutRecording,
  saveSongYoutubeLink,
  undoSongLinkChange,
} from './song-links';

const LINK = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

describeIfRls('song links queue on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoTeacher: SeededUser;
  const songs = { queued: '', exercise: '', linked: '', notMine: '' };

  const readSong = async (id: string) => {
    const { data } = await fx.service
      .from('songs')
      .select('youtube_url, category')
      .eq('id', id)
      .single();
    return data;
  };
  /** Every id in the queue, page by page. */
  const queueIds = async (limit: number) => {
    const ids: string[] = [];
    for (let offset = 0; ; offset += limit) {
      const page = await getSongsMissingLink({ limit, offset });
      ids.push(...page.songs.map((song) => song.id));
      if (page.songs.length < limit) return { ids, total: page.total };
    }
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    demoTeacher = await createRlsUser(fx.service, 'teacher', `links-demo-${Date.now()}`);
    songs.queued = await fx.seedSong('links-queued');
    songs.exercise = await fx.seedSong('links-exercise');
    songs.linked = await fx.seedSong('links-linked');
    songs.notMine = await fx.seedSong('links-not-mine', fx.teacherB.id);
    await updateRow(fx.service, 'songs', songs.queued, { category: 'Rock' });
    await updateRow(fx.service, 'songs', songs.exercise, {
      category: NO_RECORDING_CATEGORIES.exercise,
    });
    await updateRow(fx.service, 'songs', songs.linked, { youtube_url: LINK });
  }, 60_000);

  afterAll(async () => {
    if (demoTeacher) await fx.service.auth.admin.deleteUser(demoTeacher.userId);
    await fx?.cleanup();
  });

  it('pages through the queue with a total, leaving out linked and no-recording songs', async () => {
    await actAs(fx.teacherA);
    const all = await queueIds(200);
    expect(all.ids).toContain(songs.queued);
    expect(all.ids).not.toContain(songs.exercise);
    expect(all.ids).not.toContain(songs.linked);
    // Someone else's song: a teacher could not save a link on it.
    expect(all.ids).not.toContain(songs.notMine);
    expect(await saveSongYoutubeLink(songs.notMine, LINK)).toHaveProperty('success', false);
    expect((await readSong(songs.notMine))?.youtube_url).toBeNull();
    expect(all.ids).toHaveLength(all.total);

    const first = await getSongsMissingLink({ limit: 1 });
    expect(first.songs).toHaveLength(1);
    expect(first.total).toBe(all.total);
    await expect(getSongsMissingLink({ limit: 0 })).resolves.toEqual({
      songs: [],
      total: 0,
      error: 'Invalid page',
    });
  });

  it('saves a link and undoes it; a second undo is refused', async () => {
    await actAs(fx.teacherA);
    const saved = await saveSongYoutubeLink(songs.queued, LINK);
    const undo: SongLinkUndo = {
      songId: songs.queued,
      field: 'youtube_url',
      expected: LINK,
      restore: null,
    };
    expect(saved).toEqual({ success: true, undo });
    expect((await readSong(songs.queued))?.youtube_url).toBe(LINK);

    await expect(undoSongLinkChange(undo)).resolves.toEqual({ success: true });
    expect((await readSong(songs.queued))?.youtube_url).toBeNull();
    await expect(undoSongLinkChange(undo)).resolves.toEqual({
      success: false,
      error: 'linkSaveFailed',
    });
  });

  it('files a song as an exercise and puts its old category back', async () => {
    await actAs(fx.teacherA);
    const marked = await markSongWithoutRecording(songs.queued, 'exercise');
    expect(marked.undo).toEqual({
      songId: songs.queued,
      field: 'category',
      expected: NO_RECORDING_CATEGORIES.exercise,
      restore: 'Rock',
    });
    expect((await readSong(songs.queued))?.category).toBe(NO_RECORDING_CATEGORIES.exercise);

    await expect(undoSongLinkChange(marked.undo as SongLinkUndo)).resolves.toEqual({
      success: true,
    });
    expect((await readSong(songs.queued))?.category).toBe('Rock');
  });

  it('keeps an edit made after the action instead of undoing over it', async () => {
    await actAs(fx.teacherA);
    const marked = await markSongWithoutRecording(songs.queued, 'other');
    await updateRow(fx.service, 'songs', songs.queued, { category: 'Jazz' });
    await expect(undoSongLinkChange(marked.undo as SongLinkUndo)).resolves.toEqual({
      success: false,
      error: 'linkSaveFailed',
    });
    expect((await readSong(songs.queued))?.category).toBe('Jazz');
  });

  it('refuses students, demo accounts and malformed input', async () => {
    await actAs(fx.studentA1);
    await expect(getSongsMissingLink()).resolves.toEqual({
      songs: [],
      total: 0,
      error: 'Not allowed',
    });
    await expect(saveSongYoutubeLink(songs.queued, LINK)).resolves.toEqual({
      success: false,
      error: 'linkNotAllowed',
    });

    await actAs(demoTeacher);
    await expect(markSongWithoutRecording(songs.queued, 'other')).resolves.toEqual({
      success: false,
      error: 'linkNotAllowed',
    });

    await actAs(fx.teacherA);
    await expect(saveSongYoutubeLink(songs.queued, 'https://example.com')).resolves.toEqual({
      success: false,
      error: 'invalidYoutubeLink',
    });
    await expect(markSongWithoutRecording(songs.queued, 'nothing' as 'other')).resolves.toEqual({
      success: false,
      error: 'linkSaveFailed',
    });
    await expect(
      undoSongLinkChange({
        songId: songs.queued,
        field: 'category',
        expected: 'Rock',
        restore: null,
      } as unknown as SongLinkUndo)
    ).resolves.toEqual({ success: false, error: 'linkSaveFailed' });
    await expect(
      saveSongYoutubeLink('00000000-0000-4000-8000-000000000000', LINK)
    ).resolves.toEqual({ success: false, error: 'linkSaveFailed' });
  });
});

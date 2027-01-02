/**
 * The song of the week on the real database: an admin picks it, signed-in people
 * see it until its last day, a student puts it into their own repertoire, once.
 *
 * There is one active pick for the whole database, so everything that sets one
 * is in this file: two suites at once would take the pick from each other. The
 * tests build on each other in order. The dev stack is shared: the real pick is
 * remembered first and given back at the end.
 *
 * No screen calls `deactivateSongOfTheWeek` and `searchSongsForSotw` yet.
 *
 * @see app/actions/song-of-the-week.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  revalidatedPaths,
  rlsSongTitle,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import {
  addSotwToRepertoire,
  deactivateSongOfTheWeek,
  getCurrentSongOfTheWeek,
  searchSongsForSotw,
  setSongOfTheWeek,
} from './song-of-the-week';

const UNKNOWN_SONG = '00000000-0000-4000-8000-000000000000';
const ADMIN_ONLY = { error: 'Unauthorized — admin access required' };
const STUDENT_ONLY = { error: 'Unauthorized — student access required' };

describeIfRls('song of the week', () => {
  const token = `sotw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let demoAdmin: Awaited<ReturnType<typeof createRlsUser>>;
  let first: string;
  let songId: string;
  let previousActive: string[] = [];

  const activePicks = async () => {
    const { data, error } = await fx.service
      .from('song_of_the_week')
      .select('id, song_id, selected_by, teacher_message, active_until')
      .eq('is_active', true);
    if (error) throw new Error(`read song_of_the_week failed: ${error.message}`);
    return data;
  };
  const activeSongIds = async () => (await activePicks()).map((pick) => pick.song_id);
  const entries = async (studentId: string) => {
    const { data } = await fx.service
      .from('student_repertoire')
      .select('student_id, added_by_student, current_status')
      .eq('song_id', songId)
      .eq('student_id', studentId);
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const real = { is_development: false };
    admin = await createSignedInRlsUser(fx.service, 'admin', token, real);
    demoAdmin = await createRlsUser(fx.service, 'admin', `demo-${token}`);
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, real);
    }
    first = await fx.seedSong('sotw-first');
    songId = await fx.seedSong('sotw');
    await updateRow(fx.service, 'songs', songId, { author: 'RLS author' });
    previousActive = (await activePicks()).map((pick) => pick.id);
    const { error } = await admin.client.rpc('set_song_of_the_week', { p_song_id: first });
    if (error) throw new Error(`set_song_of_the_week failed: ${error.message}`);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [admin, demoAdmin], async () => {
      const picks = () => fx.service.from('song_of_the_week');
      const removed = await picks().delete().in('song_id', [first, songId]);
      const restored = await picks().update({ is_active: true }).in('id', previousActive);
      const songs = await fx.service.from('songs').delete().like('title', `%${token}%`);
      for (const { error } of [removed, restored, songs]) if (error) throw new Error(error.message);
    });
  }, 60_000);

  describe('choosing it', () => {
    it('only an admin may, through the action and in the database itself', async () => {
      const [{ id }] = await activePicks();
      const attempts = async () => [
        await setSongOfTheWeek({ song_id: songId }),
        await deactivateSongOfTheWeek(id),
      ];
      actAsAnonymous();
      expect(await attempts()).toEqual([ADMIN_ONLY, ADMIN_ONLY]);
      for (const user of [fx.teacherA, fx.studentA1]) {
        await actAs(user);
        expect(await attempts()).toEqual([ADMIN_ONLY, ADMIN_ONLY]);
        const direct = await user.client.rpc('set_song_of_the_week', { p_song_id: songId });
        expect(direct.error).not.toBeNull();
      }
      await actAs(demoAdmin);
      const demo = { error: TEST_ACCOUNT_MUTATION_ERROR };
      expect(await attempts()).toEqual([demo, demo]);

      expect(await activeSongIds()).toEqual([first]);
    });

    it.each([
      ['no song', { teacher_message: 'x' }, expect.any(String)],
      ['a song id that is not one', { song_id: 'not-a-uuid' }, expect.any(String)],
      [
        'a message over 500 characters',
        { song_id: UNKNOWN_SONG, teacher_message: 'x'.repeat(501) },
        'Message must be 500 characters or less',
      ],
      [
        'a last day that is not a date',
        { song_id: UNKNOWN_SONG, active_until: '31/12/2026' },
        'Must be a valid date (YYYY-MM-DD)',
      ],
    ])('refuses %s before anything is saved', async (_what, input, error) => {
      await actAs(admin);
      const answer = await setSongOfTheWeek(input);
      expect(answer).toEqual({ error });
      expect(answer).not.toEqual({ error: 'Failed to set song of the week' });
      expect(await activeSongIds()).toEqual([first]);
    });

    it('a choice that cannot be saved is reported and the previous one stays', async () => {
      await actAs(admin);
      // No such song: the database refuses the new row after the old one was retired.
      expect(await setSongOfTheWeek({ song_id: UNKNOWN_SONG })).toEqual({
        error: 'Failed to set song of the week',
      });
      expect(await activeSongIds()).toEqual([first]);
    });

    it('an admin replaces the pick, with a message and a last day', async () => {
      await actAs(admin);
      const chosen = {
        song_id: songId,
        teacher_message: 'Try it slowly',
        active_until: '2099-12-31',
      };

      expect(await setSongOfTheWeek(chosen)).toEqual({ success: true });

      expect(await activePicks()).toEqual([
        { ...chosen, id: expect.any(String), selected_by: admin.id },
      ]);
      expect(revalidatedPaths).toContain('/dashboard');
    });
  });

  describe('seeing it', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it('a signed-in person gets the pick with its song, a visitor nothing', async () => {
      await actAs(fx.studentA1);
      expect(await getCurrentSongOfTheWeek()).toMatchObject({
        song_id: songId,
        teacher_message: 'Try it slowly',
        song: { id: songId, title: rlsSongTitle('sotw'), author: 'RLS author' },
      });
      actAsAnonymous();
      expect(await getCurrentSongOfTheWeek()).toBeNull();
    });

    it('a failed read shows no pick', async () => {
      await actAs(fx.studentA1);
      expect(
        await withFailingRequest({ table: 'song_of_the_week' }, getCurrentSongOfTheWeek)
      ).toBeNull();
    });

    it('it is shown to the end of its last day in Warsaw, and no longer', async () => {
      const [{ id }] = await activePicks();
      await updateRow(fx.service, 'song_of_the_week', id, { active_until: '2026-03-03' });
      await actAs(fx.studentA1);
      const shownAt = async (now: string) => {
        jest.useFakeTimers({
          now: new Date(now),
          doNotFake: [
            'hrtime',
            'nextTick',
            'performance',
            'queueMicrotask',
            'setImmediate',
            'clearImmediate',
            'setInterval',
            'clearInterval',
            'setTimeout',
            'clearTimeout',
          ],
        });
        return (await getCurrentSongOfTheWeek())?.song_id;
      };

      // 23:30 on 3 March in Warsaw, then 00:30 on 4 March: the same day in UTC.
      const lastEvening = await shownAt('2026-03-03T22:30:00Z');
      const nextDay = await shownAt('2026-03-03T23:30:00Z');

      jest.useRealTimers();
      await updateRow(fx.service, 'song_of_the_week', id, { active_until: null });
      expect([lastEvening, nextDay]).toEqual([songId, undefined]);
      expect((await getCurrentSongOfTheWeek())?.song_id).toBe(songId);
    });
  });

  describe('adding it to the own repertoire', () => {
    it('refuses a visitor and a teacher and writes nothing', async () => {
      actAsAnonymous();
      expect(await addSotwToRepertoire()).toEqual(STUDENT_ONLY);
      await actAs(fx.teacherA);
      expect(await addSotwToRepertoire()).toEqual(STUDENT_ONLY);
      expect(await entries(fx.teacherA.id)).toEqual([]);
    });

    it('reports an entry that cannot be saved', async () => {
      await actAs(fx.studentA1);
      const failing = { method: 'POST', table: 'rpc/add_song_to_my_repertoire' };
      expect(await withFailingRequest(failing, addSotwToRepertoire)).toEqual({
        error: 'Could not add this song right now',
      });
      expect(await entries(fx.studentA1.id)).toEqual([]);
    });

    it('adds the pick for the student, and a second click keeps one entry', async () => {
      await actAs(fx.studentA1);

      const added = await addSotwToRepertoire();
      const again = await addSotwToRepertoire();

      expect(added).toEqual({ success: true, id: expect.any(String) });
      expect(again).toEqual(added);
      expect(await entries(fx.studentA1.id)).toEqual([
        { student_id: fx.studentA1.id, added_by_student: true, current_status: 'to_learn' },
      ]);
      expect(await entries(fx.studentB1.id)).toEqual([]);
    });
  });

  describe('searching a song to pick', () => {
    const title = (name: string) => rlsSongTitle(`${token} ${name}`);

    it('finds songs by title or artist, in title order, at most 20 and none from the bin', async () => {
      const numbers = Array.from({ length: 21 }, (_, i) => String(i + 1).padStart(2, '0'));
      const { error } = await fx.service
        .from('songs')
        .insert([
          ...numbers.map((n) => ({ title: title(n), author: 'RLS', level: 'beginner' })).reverse(),
          { title: title('00 binned'), author: 'RLS', deleted_at: new Date().toISOString() },
          { title: title('by artist'), author: `Artist ${token}x` },
        ]);
      if (error) throw new Error(`seed songs failed: ${error.message}`);
      await actAs(admin);
      const found = async (query: string) => {
        const answer = await searchSongsForSotw(query);
        if ('error' in answer) throw new Error(answer.error);
        return answer.songs;
      };

      const byTitle = await found(token.toUpperCase());
      expect(byTitle.map((song) => song.title)).toEqual(numbers.slice(0, 20).map(title));
      expect(byTitle[0]).toEqual({
        id: expect.any(String),
        title: title('01'),
        author: 'RLS',
        level: 'beginner',
      });
      expect((await found(`artist ${token}x`)).map((song) => song.title)).toEqual([
        title('by artist'),
      ]);
      expect(await found(`${token} nothing like it`)).toEqual([]);
      expect(await found('   ')).toHaveLength(20);
    });

    it('is for an admin only, and a failed search is not an empty result', async () => {
      actAsAnonymous();
      expect(await searchSongsForSotw(token)).toEqual({ error: 'Unauthorized' });
      for (const user of [fx.teacherA, fx.studentA1]) {
        await actAs(user);
        expect(await searchSongsForSotw(token)).toEqual({ error: 'Unauthorized' });
      }
      await actAs(admin);
      // That it is reported is what counts; the words are not held here.
      expect(await withFailingRequest({ table: 'songs' }, () => searchSongsForSotw(token))).toEqual(
        { error: expect.any(String) }
      );
    });
  });

  describe('taking it down', () => {
    it('a failed save is reported and the pick stays; then it is gone for everyone', async () => {
      const [{ id }] = await activePicks();
      await actAs(admin);
      const failing = { method: 'PATCH', table: 'song_of_the_week' };
      expect(await withFailingRequest(failing, () => deactivateSongOfTheWeek(id))).toEqual({
        error: 'Failed to remove song of the week',
      });
      expect(await activeSongIds()).toEqual([songId]);

      expect(await deactivateSongOfTheWeek(id)).toEqual({ success: true });

      expect(await activePicks()).toEqual([]);
      await actAs(fx.studentA1);
      expect(await getCurrentSongOfTheWeek()).toBeNull();
      expect(await addSotwToRepertoire()).toEqual({
        error: 'No song of the week is currently active',
      });
    });
  });
});

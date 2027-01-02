/**
 * Sending a song request and listing them through the real server actions, on
 * the real database: a student sends and sees their own, a teacher sees those
 * of their own students. What happens to a request afterwards, and who is told
 * of a new one: song-requests.rls.test.ts.
 *
 * @see app/actions/song-requests.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { getSongRequests, submitSongRequest } from './song-requests';

describeIfRls('sending and listing song requests', () => {
  const token = `RLS request-list-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  const stored = async (title: string) => {
    const { data, error } = await fx.service
      .from('song_requests')
      .select('student_id, title, artist, notes, url, status')
      .eq('title', title);
    if (error) throw new Error(`read song_requests failed: ${error.message}`);
    return data;
  };
  /** The titles the signed-in person is shown, those of this run only. */
  const shown = async (filter?: string) => {
    const { requests, error } = await getSongRequests(filter);
    if (error) throw new Error(error);
    return requests.map(({ title }) => title).filter((title) => title.startsWith(token));
  };
  const listed = {
    older: `${token} A older`,
    newer: `${token} A newer`,
    other: `${token} B`,
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', 'request-list', { is_development: false });
    const ask = (student_id: string, title: string, row: Record<string, unknown>) =>
      seedRow(fx.service, 'song_requests', { student_id, title, ...row });
    await ask(fx.studentA1.id, listed.older, {
      status: 'approved',
      created_at: '2026-01-01T00:00:00Z',
    });
    await ask(fx.studentA1.id, listed.newer, { created_at: '2026-01-02T00:00:00Z' });
    await ask(fx.studentB1.id, listed.other, { created_at: '2026-01-03T00:00:00Z' });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [admin], async () => {
      const mine = fx.service.from('song_requests').delete().like('title', `${token}%`);
      const { data, error } = await mine.select('id');
      if (error) throw new Error(`song_requests: ${error.message}`);
      const ids = data.map((row) => row.id);
      const notices = fx.service.from('in_app_notifications').delete().in('entity_id', ids);
      const { error: noticesError } = await notices;
      if (noticesError) throw new Error(`in_app_notifications: ${noticesError.message}`);
    });
  }, 60_000);

  describe('the list', () => {
    it("a student sees their own requests, the newest first, and not another student's", async () => {
      await actAs(fx.studentA1);
      expect(await shown()).toEqual([listed.newer, listed.older]);
      await actAs(fx.studentB1);
      expect(await shown()).toEqual([listed.other]);
    });

    it('a teacher sees the requests of their own students, with the name of the student', async () => {
      await actAs(fx.teacherA);
      expect(await shown()).toEqual([listed.newer, listed.older]);
      const { requests } = await getSongRequests();
      const { data } = await fx.service
        .from('profiles')
        .select('id, full_name')
        .eq('id', fx.studentA1.id)
        .single();
      expect(requests.find(({ title }) => title === listed.newer)?.student).toEqual(data);
      await actAs(fx.teacherB);
      expect(await shown()).toEqual([listed.other]);
    });

    it('an admin sees the requests of every student', async () => {
      await actAs(admin);
      expect(await shown()).toEqual([listed.other, listed.newer, listed.older]);
    });

    it('can be narrowed to one status; "all" shows every one', async () => {
      await actAs(fx.teacherA);
      expect(await shown('approved')).toEqual([listed.older]);
      expect(await shown('pending')).toEqual([listed.newer]);
      expect(await shown('rejected')).toEqual([]);
      expect(await shown('all')).toEqual([listed.newer, listed.older]);
    });

    it('leaves out a request whose student the teacher cannot see', async () => {
      await actAs(fx.teacherA);
      // A demo student is hidden from real accounts.
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: true });
      const whileHidden = await shown();
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
      expect(whileHidden).toEqual([]);
      expect(await shown()).toHaveLength(2);
    });

    it('a visitor and a failed read get an error, not an empty list alone', async () => {
      actAsAnonymous();
      expect(await getSongRequests()).toEqual({ requests: [], error: 'Not authenticated' });
      await actAs(fx.teacherA);
      expect(await withFailingRequest({ table: 'song_requests' }, getSongRequests)).toEqual({
        requests: [],
        error: 'Failed to load requests',
      });
    });
  });

  describe('sending', () => {
    it('stores what the student wrote, under their own profile; empty fields as nothing', async () => {
      await actAs(fx.studentA1);
      const full = {
        title: `${token} full`,
        artist: 'Artist',
        notes: 'the slow version',
        url: 'https://example.com/song',
      };
      const sent = await submitSongRequest(full);
      expect(sent).toEqual({ success: true, request: expect.objectContaining(full) });
      const own = { student_id: fx.studentA1.id, status: 'pending' };
      expect(await stored(full.title)).toEqual([{ ...own, ...full }]);

      const title = `${token} bare`;
      await submitSongRequest({ title, artist: '', notes: '', url: '' });
      expect(await stored(title)).toEqual([
        { ...own, title, artist: null, notes: null, url: null },
      ]);
    });

    it('a visitor, a teacher, a demo student and a request without a title are refused', async () => {
      const title = `${token} refused`;
      const refused = (error: string) => ({ success: false, error });
      actAsAnonymous();
      expect(await submitSongRequest({ title })).toEqual(refused('Not authenticated'));
      await actAs(fx.teacherA);
      expect(await submitSongRequest({ title })).toEqual(
        refused('Only students can submit song requests')
      );
      await actAs(fx.studentA1);
      expect(await submitSongRequest({ title: '' })).toEqual(refused('Song title is required'));
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: true });
      const demo = await submitSongRequest({ title });
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
      expect(demo).toEqual(refused(TEST_ACCOUNT_MUTATION_ERROR));
      expect(await stored(title)).toEqual([]);
    });

    it('a request that cannot be saved is reported, and the teacher is not told of it', async () => {
      await actAs(fx.studentA1);
      const notices = async () => {
        const { count, error } = await fx.service
          .from('in_app_notifications')
          .select('id', { count: 'exact', head: true })
          .eq('profile_id', fx.teacherA.id);
        if (error) throw new Error(error.message);
        return count;
      };
      const before = await notices();
      const title = `${token} failed`;
      const failing = { method: 'POST', table: 'song_requests' };
      expect(await withFailingRequest(failing, () => submitSongRequest({ title }))).toEqual({
        success: false,
        error: 'Failed to submit request',
      });
      expect(await stored(title)).toEqual([]);
      expect(await notices()).toBe(before);
    });
  });
});

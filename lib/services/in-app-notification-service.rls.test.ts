/**
 * The inbox of one person on a real database: whose messages are listed, counted and
 * marked as read, in what order, which page. The module works past the row rules
 * (admin client), so the filter in the query is all that keeps other inboxes out.
 */
import '@/tests/helpers/no-log-persist';

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';

import {
  getUnreadCount,
  getUserNotifications,
  markAllAsRead,
  markAsRead,
} from './in-app-notification-service';

const TOTAL = 55;
const START = Date.UTC(2026, 0, 1);
/** Message `n` came `n` minutes after the first; every third one was read. */
const message = (n: number) => ({
  title: `Message ${n}`,
  created_at: new Date(START + n * 60_000).toISOString(),
  is_read: n % 3 === 0,
});
const numbers = Array.from({ length: TOTAL }, (_, i) => i + 1);
/** Stored in another order than the one they are read in. */
const shuffled = [...numbers].sort((a, b) => ((a * 7) % TOTAL) - ((b * 7) % TOTAL));
const newestFirst = [...numbers].reverse().map((n) => `Message ${n}`);
const unreadNewestFirst = [...numbers]
  .reverse()
  .filter((n) => n % 3 !== 0)
  .map((n) => `Message ${n}`);

describeIfRls('getUserNotifications', () => {
  let fx: TwoTeacherFixture;
  const give = async (profile_id: string, rows: Record<string, unknown>[]) => {
    const { error } = await fx.service.from('in_app_notifications').insert(
      rows.map((row) => ({
        profile_id,
        notification_type: 'lesson_recap',
        body: 'Body',
        ...row,
      }))
    );
    if (error) throw new Error(`in_app_notifications: ${error.message}`);
  };
  const titles = async (options?: Parameters<typeof getUserNotifications>[1]) =>
    (await getUserNotifications(fx.studentA1.id, options)).map((row) => row.title);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await give(fx.studentA1.id, shuffled.map(message));
    // Newer than every message of the other student, and unread.
    await give(fx.studentB1.id, [{ title: 'For somebody else' }]);
  }, 60_000);

  // The messages go with the accounts.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('gives the 50 newest of this person, newest first, when nothing is asked for', async () => {
    expect(await titles()).toEqual(newestFirst.slice(0, 50));
  });

  it('gives as many as asked for', async () => {
    expect(await titles({ limit: 3 })).toEqual(newestFirst.slice(0, 3));
    expect(await titles({ limit: 200 })).toEqual(newestFirst);
  });

  it('a second page goes on where the first one ends', async () => {
    expect(await titles({ limit: 20, offset: 0 })).toEqual(newestFirst.slice(0, 20));
    expect(await titles({ limit: 20, offset: 20 })).toEqual(newestFirst.slice(20, 40));
    expect(await titles({ limit: 20, offset: 40 })).toEqual(newestFirst.slice(40));
  });

  it('a page without a size has 50, like the first read', async () => {
    expect(await titles({ offset: 2 })).toEqual(newestFirst.slice(2, 52));
  });

  it('unread only: read messages are left out, and do not take a place on a page', async () => {
    expect(await titles({ unreadOnly: true })).toEqual(unreadNewestFirst);
    expect(await titles({ unreadOnly: true, limit: 10, offset: 10 })).toEqual(
      unreadNewestFirst.slice(10, 20)
    );
  });

  it('gives every column the inbox uses, as stored', async () => {
    const full = {
      notification_type: 'assignment_created',
      title: 'New assignment',
      body: 'Scales',
      icon: 'book',
      variant: 'success',
      action_url: '/dashboard/assignments/1',
      action_label: 'Open',
      entity_type: 'assignment',
      entity_id: '1',
      priority: 8,
      is_read: true,
      read_at: '2026-02-01T10:05:00+00:00',
      created_at: '2026-02-01T10:00:00+00:00',
      updated_at: '2026-02-01T10:05:00+00:00',
      expires_at: '2026-03-01T10:00:00+00:00',
    };
    await give(fx.teacherA.id, [full]);

    expect(await getUserNotifications(fx.teacherA.id)).toEqual([
      { id: expect.any(String), profile_id: fx.teacherA.id, ...full },
    ]);
  });

  it('gives an empty list to a person without messages, and when they cannot be read', async () => {
    expect(await getUserNotifications(fx.teacherB.id)).toEqual([]);
    expect(await withFailingRequest({ table: 'in_app_notifications' }, () => titles())).toEqual([]);
  });

  describe('the number of unread messages, and marking them as read', () => {
    const READ_BEFORE = '2026-01-05T08:00:00+00:00';
    const inbox = async (profileId: string) => {
      const { data, error } = await fx.service
        .from('in_app_notifications')
        .select('id, title, is_read, read_at')
        .eq('profile_id', profileId)
        .order('title');
      if (error) throw new Error(error.message);
      return data;
    };
    const unread = async (profileId: string) =>
      (await inbox(profileId)).filter((row) => !row.is_read).map((row) => row.title);

    beforeAll(() =>
      give(fx.teacherB.id, [
        { title: 'Before', is_read: true, read_at: READ_BEFORE },
        { title: 'One', is_read: false },
        { title: 'Three', is_read: false },
        { title: 'Two', is_read: false },
      ])
    );

    it('counts what this person has not read', async () => {
      expect(await getUnreadCount(fx.teacherB.id)).toBe(3);
      expect(await getUnreadCount(fx.studentB1.id)).toBe(1);
    });

    it('marks one message of this person, never one of somebody else', async () => {
      const [theirs] = await inbox(fx.studentB1.id);
      await markAsRead(theirs.id, fx.teacherB.id);
      expect(await inbox(fx.studentB1.id)).toEqual([theirs]);

      const before = Date.now();
      const one = (await inbox(fx.teacherB.id)).find((row) => row.title === 'One')!;
      expect(await markAsRead(one.id, fx.teacherB.id)).toBe(true);
      expect(await unread(fx.teacherB.id)).toEqual(['Three', 'Two']);
      const marked = (await inbox(fx.teacherB.id)).find((row) => row.id === one.id);
      expect(Date.parse(marked!.read_at!)).toBeGreaterThanOrEqual(before);
    });

    it('marks all of this person: what was read before keeps its time, other inboxes stay', async () => {
      expect(await markAllAsRead(fx.teacherB.id)).toBe(true);
      expect(await unread(fx.teacherB.id)).toEqual([]);
      expect((await inbox(fx.teacherB.id))[0]).toMatchObject({
        title: 'Before',
        read_at: READ_BEFORE,
      });
      expect(await unread(fx.studentB1.id)).toEqual(['For somebody else']);
    });

    it('a failed write answers false, a failed count 0', async () => {
      const failing = <T>(method: string, run: () => Promise<T>) =>
        withFailingRequest({ table: 'in_app_notifications', method }, run);
      const [theirs] = await inbox(fx.studentB1.id);
      expect(await failing('PATCH', () => markAsRead(theirs.id, fx.studentB1.id))).toBe(false);
      expect(await failing('PATCH', () => markAllAsRead(fx.studentB1.id))).toBe(false);
      expect(await failing('HEAD', () => getUnreadCount(fx.studentB1.id))).toBe(0);
      expect(await unread(fx.studentB1.id)).toEqual(['For somebody else']);
    });
  });
});

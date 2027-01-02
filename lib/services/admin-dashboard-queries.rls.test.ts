/**
 * The admin dashboard's totals, newest people and open invites on the real
 * database, read by an admin who is not a teacher. The dev database is shared,
 * so each read is narrowed to this suite's rows (`withOnlyRows`); which of them
 * count, their order and the length of the list stay the query's own.
 *
 * A failed query: admin-dashboard-queries.unit.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';

import { getPendingInvites, getPlatformPulse, getRecentUsers } from './admin-dashboard-queries';

describeIfRls('admin dashboard queries on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `pulse-${Date.now().toString(36)}`);
    await actAs(admin);
  }, 60_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  describe('getPlatformPulse', () => {
    it('counts people by role: the admin is a user, not a student or a teacher', async () => {
      const people = [admin, fx.teacherA, fx.teacherB, fx.studentA1].map(({ id }) => id);
      expect(await withOnlyRows('profiles', people, getPlatformPulse)).toMatchObject({
        totalUsers: 4,
        totalStudents: 1,
        totalTeachers: 2,
      });
    });

    it('counts the songs and lessons of every teacher, without deleted ones', async () => {
      const deleted = { deleted_at: new Date().toISOString() };
      const songs = [
        await fx.seedSong('pulse A'),
        await fx.seedSong('pulse B', fx.teacherB.id),
        await fx.seedSong('pulse deleted'),
      ];
      await updateRow(fx.service, 'songs', songs[2], deleted);
      const gone = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        scheduled_at: '2030-04-01T10:00:00Z',
        ...deleted,
      });

      expect((await withOnlyRows('songs', songs, getPlatformPulse)).totalSongs).toBe(2);
      const lessons = [fx.lessonA.id, fx.lessonB.id, gone];
      expect((await withOnlyRows('lessons', lessons, getPlatformPulse)).totalLessons).toBe(2);
    });
  });

  describe('newest people and open invites', () => {
    type Person = {
      id: string;
      full_name: string | null;
      email: string | null;
      created_at: string;
    };
    /** Unclaimed profiles, newest first: one a day, back from 20 January 2020. */
    const people: Person[] = [];
    /** An account, newer than all of them. */
    let claimed: Person;
    let ids: string[];
    const NO_EMAIL = 1;
    const NO_NAME = 2;
    const DELETED = 3;
    /** The others are students: neither list is about one role. */
    const TEACHER = 5;

    beforeAll(async () => {
      // Written oldest first, so the order cannot come from the table by chance.
      for (let n = 13; n >= 0; n -= 1) {
        const values = {
          full_name: n === NO_NAME ? null : `RLS invite ${n}`,
          email: n === NO_EMAIL ? null : `rls-invite-${randomUUID()}@${RLS_EMAIL_DOMAIN}`,
          created_at: `2020-01-${20 - n}T10:00:00+00:00`,
        };
        const id = await seedRow(fx.service, 'profiles', {
          ...values,
          is_shadow: true,
          is_student: n !== TEACHER,
          is_teacher: n === TEACHER,
          deleted_at: n === DELETED ? new Date().toISOString() : null,
        });
        people.unshift({ id, ...values });
      }
      claimed = {
        id: fx.studentA1.id,
        full_name: 'RLS claimed',
        email: fx.studentA1.email,
        created_at: '2020-01-21T10:00:00+00:00',
      };
      const { id, full_name, created_at } = claimed;
      await updateRow(fx.service, 'profiles', id, { full_name, created_at });
      ids = [claimed, ...people].map((person) => person.id);
    }, 60_000);

    // No account to go with: deleted by id.
    afterAll(async () => {
      if (people.length === 0) return;
      const { error } = await fx.service
        .from('profiles')
        .delete()
        .in(
          'id',
          people.map(({ id }) => id)
        );
      if (error) throw new Error(error.message);
    });

    const live = () => [claimed, ...people.filter((_, n) => n !== DELETED)];
    const invites = () =>
      people
        .filter((_, n) => n !== DELETED && n !== NO_EMAIL)
        .map(({ id, email, created_at }) => ({ id, email, createdAt: created_at }));

    it('getRecentUsers: the ten newest, without a deleted one; a missing name or address is null', async () => {
      const listed = await withOnlyRows('profiles', ids, () => getRecentUsers());
      expect(listed).toEqual(live().slice(0, 10));
    });

    it('getRecentUsers: as many as asked for', async () => {
      expect(await withOnlyRows('profiles', ids, () => getRecentUsers(2))).toEqual(
        live().slice(0, 2)
      );
    });

    it('getPendingInvites: the six newest nobody has claimed, each with an address', async () => {
      const listed = await withOnlyRows('profiles', ids, () => getPendingInvites());
      expect(listed).toEqual(invites().slice(0, 6));
    });

    it('getPendingInvites: as many as asked for', async () => {
      expect(await withOnlyRows('profiles', ids, () => getPendingInvites(3))).toEqual(
        invites().slice(0, 3)
      );
    });
  });
});

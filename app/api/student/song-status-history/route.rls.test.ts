/**
 * GET /api/student/song-status-history on the real database: a student reads
 * their own history, a teacher that of their own students, nobody anyone else's.
 *
 * @see app/api/student/song-status-history/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET } from './route';

type History = { totalChanges: number; summary: { song: { id: string } }[] };

describeIfRls('/api/student/song-status-history — whose history', () => {
  let fx: TwoTeacherFixture;
  let song: string;

  const history = async (query = '') =>
    readResponse<History>(await GET(apiRequest(`/api/student/song-status-history${query}`)));

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    song = await fx.seedSong('status-history');
    // One stage change per student; the trigger on student_repertoire writes the history.
    for (const { id } of [fx.studentA1, fx.studentB1]) {
      const values = { student_id: id, song_id: song };
      const entry = await seedRow(fx.service, 'student_repertoire', values);
      await updateRow(fx.service, 'student_repertoire', entry, { current_status: 'started' });
    }
  }, 60_000);

  afterAll(async () => {
    // History rows go with the song and with the students (fixture cleanup).
    await fx?.cleanup();
  });

  it('refuses a visitor', async () => {
    actAsAnonymous();
    expect((await history()).status).toBe(401);
  });

  it("a student reads their own history and is refused another student's", async () => {
    await actAs(fx.studentA1);

    const own = await history();
    const other = await history(`?studentId=${fx.studentB1.id}`);

    expect(own.status).toBe(200);
    expect(own.json.totalChanges).toBe(1);
    expect(own.json.summary[0].song.id).toBe(song);
    expect(other.status).toBe(403);
  });

  it("a teacher reads their own student's history and gets nothing of another teacher's", async () => {
    await actAs(fx.teacherA);

    expect((await history(`?studentId=${fx.studentA1.id}`)).json.totalChanges).toBe(1);
    expect((await history(`?studentId=${fx.studentB1.id}`)).json.totalChanges).toBe(0);
  });

  it('answers 400 for a student id that is not an id', async () => {
    await actAs(fx.teacherA);
    expect((await history('?studentId=nope')).status).toBe(400);
  });
});

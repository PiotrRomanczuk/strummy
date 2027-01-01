/**
 * The iOS widget endpoint with a real API key on the dev stack (#3735): the
 * key owner sees their own name and upcoming lessons, nobody else's.
 */
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { GET } from './route';

type Widget = {
  user: { name: string; role: string };
  lessons: { id: string }[];
  assignments: { id: string; song: string }[];
};

describeIfRls('/api/widget/dashboard with an API key', () => {
  let fx: TwoTeacherFixture;
  let key: SeededApiKey;
  let studentKey: SeededApiKey;
  let assignmentId: string | undefined;
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Upcoming lessons for both teachers; only B's may show.
    await updateRow(fx.service, 'lessons', fx.lessonA.id, { scheduled_at: tomorrow });
    await updateRow(fx.service, 'lessons', fx.lessonB.id, { scheduled_at: tomorrow });
    key = await seedApiKey(fx.service, fx.teacherB.userId, `widget-${Date.now().toString(36)}`);
    studentKey = await seedApiKey(fx.service, fx.studentB1.userId, `widget-s-${Date.now()}`);
    // Homework goes with its student's account at cleanup.
    const { data, error } = await fx.service
      .from('assignments')
      .insert({
        teacher_id: fx.teacherB.id,
        student_id: fx.studentB1.id,
        song_id: await fx.seedSong('widget', fx.teacherB.id),
        title: 'RLS widget homework',
        status: 'not_started',
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed assignment failed: ${error?.code}`);
    assignmentId = data.id;
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await deleteApiKeys(
      fx.service,
      [key, studentKey].filter(Boolean).map((k) => k.id)
    );
    if (assignmentId) await fx.service.from('assignments').delete().eq('id', assignmentId);
    await fx.cleanup();
  });

  it("shows the key owner's name and only their own upcoming lessons", async () => {
    actAsAnonymous();
    const { status, json } = await readResponse<Widget>(
      await GET(apiRequest('/api/widget/dashboard', { bearer: key.key }))
    );
    expect(status).toBe(200);
    expect(json.user.role).toBe('teacher');
    expect(json.user.name).not.toBe('User');
    expect(json.lessons.map((l) => l.id)).toEqual([fx.lessonB.id]);
  });

  it("lists a student's open homework with its song", async () => {
    actAsAnonymous();
    const { status, json } = await readResponse<Widget>(
      await GET(apiRequest('/api/widget/dashboard', { bearer: studentKey.key }))
    );
    expect(status).toBe(200);
    expect(json.assignments.map((a) => a.id)).toEqual([assignmentId]);
    expect(json.assignments[0].song).toContain('widget');
  });
});

/** POST /api/lessons/bulk on the real database: the rows the insert really writes. */
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { POST } from './route';

type BulkResult = { success: number; failed: number; created: { id: string }[] };

describeIfRls('/api/lessons/bulk — create on the real database', () => {
  let fx: TwoTeacherFixture;
  const createdIds: string[] = [];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts are stopped by the mutation guard before the insert.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (createdIds.length > 0) await fx.service.from('lessons').delete().in('id', createdIds);
    await fx.cleanup();
  });

  it('creates the lessons of a teacher with their length and format', async () => {
    const lesson = {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      scheduled_at: new Date(Date.now() + 86_400_000).toISOString(),
      duration_minutes: 45,
      format: 'video',
    };
    await actAs(fx.teacherA);

    const { status, json } = await readResponse<BulkResult>(
      await POST(apiRequest('/api/lessons/bulk', { body: { lessons: [lesson] } }))
    );
    createdIds.push(...json.created.map((row) => row.id));

    expect({ status, success: json.success, failed: json.failed }).toEqual({
      status: 200,
      success: 1,
      failed: 0,
    });
    const { data } = await fx.service
      .from('lessons')
      .select('duration_minutes, format, status')
      .eq('id', createdIds[0]);
    expect(data).toEqual([{ duration_minutes: 45, format: 'video', status: 'SCHEDULED' }]);
  });
});

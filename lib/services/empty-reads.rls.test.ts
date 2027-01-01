/**
 * Reads where "no row" is a normal answer must not be answered with an HTTP error
 * by the database API (#3448). Real requests on the dev stack, watched at `fetch`.
 */
import '@/tests/helpers/no-log-persist';

import { upsertStudentSkill } from '@/app/actions/student-skills';
import { calculateNextLessonNumber } from '@/app/api/lessons/utils';
import { getGoogleClientAdmin } from '@/lib/google';
import { createClient } from '@/lib/supabase/server';
import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { getStudentActivityInfo, updateSingleStudentStatus } from './student-activity-helpers';

describeIfRls('reads that may find nothing', () => {
  let fx: TwoTeacherFixture;
  const realFetch = global.fetch;
  let refused: string[] = [];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture accounts are demo accounts, which by default may not write.
    process.env.DEMO_WRITES_ENABLED = 'true';
    global.fetch = async (input, init) => {
      const response = await realFetch(input, init);
      if (response.status === 406) refused.push(new URL(response.url).pathname);
      return response;
    };
  }, 60_000);

  beforeEach(() => {
    refused = [];
  });

  afterAll(async () => {
    global.fetch = realFetch;
    delete process.env.DEMO_WRITES_ENABLED;
    await fx?.cleanup();
  });

  it('a student with no coming lesson, and an id that is no student', async () => {
    const info = await getStudentActivityInfo(fx.studentA1.id);
    expect(info.nextScheduledLessonDate).toBeNull();
    expect((await updateSingleStudentStatus(fx.teacherA.id)).updated).toBe(false);
    expect((await getStudentActivityInfo(fx.teacherA.id)).studentStatus).toBeNull();
    expect(refused).toEqual([]);
  });

  it('the first lesson number of a pair', async () => {
    await actAs(fx.teacherA);
    const client = await createClient();
    expect(await calculateNextLessonNumber(client, fx.teacherA.id, fx.studentB1.id)).toBe(1);
    expect(refused).toEqual([]);
  });

  it('an account that never connected Google', async () => {
    await expect(getGoogleClientAdmin(fx.teacherA.userId)).rejects.toThrow();
    expect(refused).toEqual([]);
  });

  it('the first mark on a skill', async () => {
    const { data: skill } = await fx.service.from('skills').select('id').limit(1).single();
    await actAs(fx.teacherA);
    // The row goes with its student's account at cleanup.
    const result = await upsertStudentSkill(fx.studentA1.id, skill!.id, 'developing');
    expect(result).toEqual({ success: true });
    expect(refused).toEqual([]);
  });
});

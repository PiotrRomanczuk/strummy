/**
 * AI generation history on the real database: a teacher lists, stars and
 * deletes their own generations and never reaches another teacher's.
 *
 * @see app/actions/ai-history.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { deleteAIGeneration, getAIGenerations, toggleAIGenerationStar } from './ai-history';

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

describeIfRls('AI generation history — own rows only', () => {
  let fx: TwoTeacherFixture;
  let notes: string;
  let email: string;
  let failed: string;
  let foreign: string;

  const seed = async (profileId: string, row: Record<string, unknown>) => {
    const { data, error } = await fx.service
      .from('ai_generations')
      .insert({ profile_id: profileId, input_params: {}, ...row })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed generation failed: ${error?.message}`);
    return data.id as string;
  };
  const stored = async (id: string) => {
    const { data } = await fx.service
      .from('ai_generations')
      .select('is_starred')
      .eq('id', id)
      .maybeSingle();
    return data as { is_starred: boolean } | null;
  };
  const ids = async (filters?: Parameters<typeof getAIGenerations>[0]) =>
    (await getAIGenerations(filters)).data.map((row) => row.id);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Rows go with their profile, which `cleanup()` deletes.
    notes = await seed(fx.teacherA.id, {
      generation_type: 'lesson_notes',
      output_content: 'Barre chords, slow',
      created_at: '2026-01-01T10:00:00Z',
    });
    email = await seed(fx.teacherA.id, {
      generation_type: 'email_draft',
      output_content: 'See you on Monday',
      is_starred: true,
      created_at: '2026-01-02T10:00:00Z',
    });
    failed = await seed(fx.teacherA.id, {
      generation_type: 'lesson_notes',
      output_content: '',
      is_successful: false,
      created_at: '2026-01-03T10:00:00Z',
    });
    foreign = await seed(fx.teacherB.id, {
      generation_type: 'lesson_notes',
      output_content: 'Barre chords of somebody else',
    });
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('refuses a visitor without a session', async () => {
    await actAsAnonymous();
    expect(await getAIGenerations()).toEqual({ data: [], total: 0, error: 'Unauthorized' });
  });

  it("lists the teacher's own generations, newest first, without another teacher's", async () => {
    await actAs(fx.teacherA);
    const result = await getAIGenerations();
    expect(result.error).toBeUndefined();
    expect(result.total).toBe(3);
    expect(result.data.map((row) => row.id)).toEqual([failed, email, notes]);
  });

  it('narrows by type, star, outcome and text, and pages', async () => {
    await actAs(fx.teacherA);
    expect(await ids({ generationType: 'email_draft' })).toEqual([email]);
    expect(await ids({ isStarred: true })).toEqual([email]);
    expect(await ids({ isSuccessful: false })).toEqual([failed]);
    expect(await ids({ search: 'barre' })).toEqual([notes]);
    expect(await ids({ page: 1, pageSize: 2 })).toEqual([notes]);
  });

  it('hands back the error of a query the database refuses', async () => {
    await actAs(fx.teacherA);
    const result = await getAIGenerations({ generationType: 'no_such_type' as never });
    expect(result).toMatchObject({ data: [], total: 0, error: expect.any(String) });
  });

  it('stars and unstars an own generation', async () => {
    await actAs(fx.teacherA);
    expect(await toggleAIGenerationStar(notes)).toEqual({ success: true });
    expect(await stored(notes)).toEqual({ is_starred: true });
    expect(await toggleAIGenerationStar(notes)).toEqual({ success: true });
    expect(await stored(notes)).toEqual({ is_starred: false });
  });

  it("neither stars nor deletes another teacher's generation", async () => {
    await actAs(fx.teacherA);
    expect(await toggleAIGenerationStar(foreign)).toMatchObject({ success: false });
    // Row-level security hides the row, so the action's answer says nothing; the row does.
    await deleteAIGeneration(foreign);
    expect(await stored(foreign)).toEqual({ is_starred: false });
  });

  it('deletes an own generation; starring an unknown id and deleting a malformed one are errors', async () => {
    await actAs(fx.teacherA);
    expect(await deleteAIGeneration(notes)).toEqual({ success: true });
    expect(await stored(notes)).toBeNull();
    expect(await toggleAIGenerationStar(UNKNOWN_ID)).toMatchObject({ success: false });
    expect(await deleteAIGeneration('not-an-id')).toMatchObject({ success: false });
  });
});

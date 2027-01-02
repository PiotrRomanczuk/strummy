/**
 * AI chat history on the real database: a person lists, opens, renames,
 * archives and deletes their own conversations and never reaches anybody
 * else's. A refused update or delete changes no row and raises no error, so
 * the cases read the stored rows back. Messages and usage:
 * ai-conversations.messages.rls.test.ts; demo accounts, visitors and failed
 * calls: ai-conversations.refusals.rls.test.ts.
 *
 * @see app/actions/ai-conversations.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  archiveConversation,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  saveConversationMessages,
  updateConversationTitle,
} from './ai-conversations';

describeIfRls('AI conversations — own rows only', () => {
  let fx: TwoTeacherFixture;

  /** Conversations go with their profile in fx.cleanup(). */
  const seed = (profileId: string, title: string, row: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'ai_conversations', {
      profile_id: profileId,
      title,
      model_id: 'rls-model',
      ...row,
    });
  const rowOf = async (id: string) => {
    const { data, error } = await fx.service
      .from('ai_conversations')
      .select('id, profile_id, title, model_id, context_type, context_id, is_archived')
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(`read ai_conversations failed: ${error.message}`);
    return data;
  };
  const titles = async (filters?: Parameters<typeof listConversations>[0]) =>
    (await listConversations(filters)).data.map((row) => row.title);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('a new conversation is stored under the profile of its author', async () => {
    await actAs(fx.teacherA);
    const context = { contextType: 'lesson' as const, contextId: fx.lessonA.id };
    const named = await createConversation({ modelId: 'rls-model', title: 'Mine', ...context });
    const plain = await createConversation({ modelId: 'rls-model' });

    expect([named.error, plain.error]).toEqual([undefined, undefined]);
    const row = { profile_id: fx.teacherA.id, model_id: 'rls-model', is_archived: false };
    expect(await rowOf(named.data!.id)).toEqual({
      ...row,
      id: named.data!.id,
      title: 'Mine',
      context_type: 'lesson',
      context_id: fx.lessonA.id,
    });
    const bare = { title: null, context_type: 'general', context_id: null };
    expect(await rowOf(plain.data!.id)).toMatchObject({ ...row, ...bare });
  });

  it('lists own conversations by updated_at, newest first, by page and filter', async () => {
    const day = (n: number) => ({ updated_at: `2026-01-0${n}T10:00:00+00:00` });
    const oldest = await seed(fx.studentB1.id, 'oldest', { ...day(1), context_type: 'song' });
    const newest = await seed(fx.studentB1.id, 'newest', day(3));
    const archived = await seed(fx.studentB1.id, 'archived', { ...day(2), is_archived: true });
    await seed(fx.teacherA.id, 'of somebody else', day(4));

    await actAs(fx.studentB1);
    // The page shows the title and the date, and opens and deletes a chat by the id.
    expect((await listConversations()).data).toMatchObject([
      { id: newest, title: 'newest', ...day(3) },
      { id: archived, title: 'archived', ...day(2) },
      { id: oldest, title: 'oldest', ...day(1) },
    ]);
    expect(await titles({ isArchived: false })).toEqual(['newest', 'oldest']);
    expect(await titles({ contextType: 'song' })).toEqual(['oldest']);
    const second = await listConversations({ page: 1, pageSize: 2 });
    expect(second.data.map((row) => row.title)).toEqual(['oldest']);
    expect(second.total).toBe(3);
  });

  describe('an older chat that gets another question', () => {
    let order: (string | null)[];

    beforeAll(async () => {
      const older = await seed(fx.teacherB.id, 'older', { updated_at: '2026-01-01T10:00:00Z' });
      await seed(fx.teacherB.id, 'started later', { updated_at: '2026-01-02T10:00:00Z' });
      const first = { conversation_id: older, content: 'first' };
      await seedRow(fx.service, 'ai_messages', { ...first, role: 'user' });
      await seedRow(fx.service, 'ai_messages', { ...first, role: 'assistant' });

      await actAs(fx.teacherB);
      const second = { userMessage: 'second', assistantMessage: 'answer', modelId: 'rls-model' };
      const saved = await saveConversationMessages({ conversationId: older, ...second });
      if (saved.error) throw new Error(`the second question was not saved: ${saved.error}`);
      order = await titles();
    });

    // Known fault: only the first question and answer of a chat move its updated_at.
    it.failing('is the first one in the list', () => {
      expect(order[0]).toBe('older');
    });
  });

  it('the owner renames, archives and deletes exactly the one they chose', async () => {
    const id = await seed(fx.teacherA.id, 'before');
    const other = await seed(fx.teacherA.id, 'untouched');
    const untouched = await rowOf(other);
    await actAs(fx.teacherA);

    expect(await updateConversationTitle(id, 'after')).toEqual({});
    expect(await archiveConversation(id, true)).toEqual({});
    expect(await rowOf(id)).toMatchObject({ title: 'after', is_archived: true });
    expect(await archiveConversation(id, false)).toEqual({});
    expect(await rowOf(id)).toMatchObject({ is_archived: false });
    expect(await deleteConversation(id)).toEqual({});
    expect(await rowOf(id)).toBeNull();
    expect(await rowOf(other)).toEqual(untouched);
  });

  it('another teacher neither opens nor changes it', async () => {
    const id = await seed(fx.teacherA.id, 'private');
    const own = await seed(fx.teacherB.id, 'of teacher B');
    const before = await rowOf(id);

    await actAs(fx.teacherB);
    expect(await getConversation(id)).toEqual({ error: expect.any(String) });
    for (const target of [id, own]) {
      await updateConversationTitle(target, 'by teacher B');
      await archiveConversation(target, true);
    }
    await deleteConversation(id);

    // The same calls reached teacher B's own chat, so the database was answering.
    expect((await getConversation(own)).data).toMatchObject({
      title: 'by teacher B',
      is_archived: true,
      messages: [],
    });
    expect(await rowOf(id)).toEqual(before);
  });
});

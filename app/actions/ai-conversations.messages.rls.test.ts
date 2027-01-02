/**
 * AI chat messages and the daily usage counter on the real database: what the
 * actions store, for whom, and that nobody writes into another person's chat.
 * Demo accounts and visitors: ai-conversations.refusals.rls.test.ts.
 *
 * @see app/actions/ai-conversations.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { getConversation, saveConversationMessages, trackAIUsage } from './ai-conversations';

/** Only the date is fake: the requests to the database need real timers. */
const REAL_TIMERS =
  'hrtime nextTick performance queueMicrotask setImmediate clearImmediate setInterval clearInterval setTimeout clearTimeout'.split(
    ' '
  ) as 'setTimeout'[];

describeIfRls('AI chat messages and usage', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  /** Conversations, their messages and usage rows go with the account at the end. */
  const conversationOf = (profileId: string) =>
    seedRow(fx.service, 'ai_conversations', { profile_id: profileId, model_id: 'rls-model' });
  const titleOf = async (id: string) => {
    const { data, error } = await fx.service
      .from('ai_conversations')
      .select('title')
      .eq('id', id)
      .single();
    if (error) throw new Error(`read ai_conversations failed: ${error.message}`);
    return data.title;
  };
  const contentsOf = async (conversationId: string) => {
    const { data, error } = await fx.service
      .from('ai_messages')
      .select('content')
      .eq('conversation_id', conversationId);
    if (error) throw new Error(`read ai_messages failed: ${error.message}`);
    return data.map((row) => row.content);
  };
  const pair = (conversationId: string, userMessage: string, assistantMessage: string) => ({
    conversationId,
    userMessage,
    assistantMessage,
    modelId: 'rls-model',
  });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', 'ai-usage', { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin]);
  });

  it('stores the question and the answer, and the owner reads both back', async () => {
    const id = await conversationOf(fx.teacherA.id);
    await actAs(fx.teacherA);
    const spent = { tokensUsed: 42, latencyMs: 900 };
    expect(await saveConversationMessages({ ...pair(id, 'Hello', 'Hi there'), ...spent })).toEqual(
      {}
    );

    const messages = (await getConversation(id)).data?.messages ?? [];
    expect(messages).toHaveLength(2);
    expect(messages.find((message) => message.role === 'user')).toMatchObject({
      content: 'Hello',
      model_id: null,
    });
    expect(messages.find((message) => message.role === 'assistant')).toMatchObject({
      content: 'Hi there',
      model_id: 'rls-model',
      tokens_used: 42,
      latency_ms: 900,
    });
  });

  it('names the chat after its first question, over 60 characters shortened', async () => {
    const [id, whole, untouched] = [
      await conversationOf(fx.teacherA.id),
      await conversationOf(fx.teacherA.id),
      await conversationOf(fx.teacherA.id),
    ];
    await actAs(fx.teacherA);

    await saveConversationMessages(pair(whole, 'q'.repeat(60), 'a'));
    expect(await titleOf(whole)).toBe('q'.repeat(60));
    await saveConversationMessages(pair(id, 'q'.repeat(61), 'a1'));
    expect(await titleOf(id)).toBe(`${'q'.repeat(57)}...`);
    await saveConversationMessages(pair(id, 'second question', 'a2'));
    expect(await titleOf(id)).toBe(`${'q'.repeat(57)}...`);
    expect(await titleOf(untouched)).toBeNull();

    // The two messages of a pair share one timestamp, so only the pairs have an order.
    const contents = (await getConversation(id)).data?.messages.map((message) => message.content);
    expect(contents?.slice(0, 2).sort()).toEqual(['a1', 'q'.repeat(61)]);
    expect(contents?.slice(2).sort()).toEqual(['a2', 'second question']);
  });

  it("nobody writes into another person's chat", async () => {
    const id = await conversationOf(fx.teacherA.id);
    const injected = pair(id, 'injected', 'x');

    await actAs(fx.teacherB);
    expect(await saveConversationMessages(injected)).toEqual({ error: expect.any(String) });
    expect(await contentsOf(id)).toEqual([]);
    expect(await titleOf(id)).toBeNull();

    // From the owner the same message goes in, so the refusal was about the person.
    await actAs(fx.teacherA);
    expect(await saveConversationMessages(injected)).toEqual({});
    expect((await contentsOf(id)).sort()).toEqual(['injected', 'x']);
  });

  it('adds usage up per person, model and day', async () => {
    const earlier = { date: '2026-01-01', model_id: 'rls-model', request_count: 7 };
    await seedRow(fx.service, 'ai_usage_stats', { ...earlier, profile_id: fx.teacherA.id });
    // A call counts for the UTC day it is made on. Here it is 31 December in UTC and already
    // 1 January in Warsaw; the clock stands still, so all calls fall on one day.
    jest.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z'), doNotFake: REAL_TIMERS });
    try {
      await actAs(fx.teacherB);
      await trackAIUsage({ modelId: 'rls-model', tokensUsed: 5, latencyMs: 50 });
      await actAs(fx.teacherA);
      await trackAIUsage({ modelId: 'rls-model', tokensUsed: 100, latencyMs: 1000 });
      await trackAIUsage({ modelId: 'rls-model', tokensUsed: 20, latencyMs: 300, isError: true });
      await trackAIUsage({ modelId: 'rls-other-model' });
      // An admin can read the rows of both teachers, and still adds to their own only.
      await actAs(admin);
      await trackAIUsage({ modelId: 'rls-model' });
      await trackAIUsage({ modelId: 'rls-model' });
    } finally {
      jest.useRealTimers();
    }

    const usageOf = async (profileId: string) => {
      const { data, error } = await fx.service
        .from('ai_usage_stats')
        .select('date, model_id, request_count, total_tokens, total_latency_ms, error_count')
        .eq('profile_id', profileId)
        .order('date')
        .order('model_id');
      if (error) throw new Error(`read ai_usage_stats failed: ${error.message}`);
      return data.map((row) => Object.values(row));
    };
    expect(await usageOf(fx.teacherA.id)).toEqual([
      ['2026-01-01', 'rls-model', 7, 0, 0, 0],
      ['2026-12-31', 'rls-model', 2, 120, 1300, 1],
      ['2026-12-31', 'rls-other-model', 1, 0, 0, 0],
    ]);
    expect(await usageOf(fx.teacherB.id)).toEqual([['2026-12-31', 'rls-model', 1, 5, 50, 0]]);
    expect(await usageOf(admin.id)).toEqual([['2026-12-31', 'rls-model', 2, 0, 0, 0]]);
  });
});

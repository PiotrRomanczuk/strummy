/**
 * "Was this answer helpful?" on the real database: which answer is rated, what is
 * saved, and that nobody rates an answer in another person's chat.
 *
 * @see app/actions/ai-feedback.ts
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
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { getLatestAssistantMessageId, submitAIFeedback } from './ai-feedback';

describeIfRls('AI answer feedback', () => {
  let fx: TwoTeacherFixture;
  let conversationId: string;
  let firstAnswer: string;
  let lastAnswer: string;

  const conversation = () =>
    seedRow(fx.service, 'ai_conversations', { profile_id: fx.teacherA.id, model_id: 'rls-model' });
  const message = (role: 'user' | 'assistant', minute: number, chat = conversationId) =>
    seedRow(fx.service, 'ai_messages', {
      conversation_id: chat,
      role,
      content: `RLS ${role} ${minute}`,
      created_at: new Date(Date.UTC(2035, 0, 1, 10, minute)).toISOString(),
    });
  /** What is saved for the two answers, the first one first. */
  const ratings = async () => {
    const { data, error } = await fx.service
      .from('ai_messages')
      .select('is_helpful')
      .eq('conversation_id', conversationId)
      .eq('role', 'assistant')
      .order('created_at');
    if (error) throw new Error(`read ai_messages failed: ${error.message}`);
    return data.map((row) => row.is_helpful);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  // The conversations and their messages go with the account at the end.
  afterAll(() => fx?.cleanup());

  beforeEach(async () => {
    conversationId = await conversation();
    lastAnswer = await message('assistant', 3);
    firstAnswer = await message('assistant', 1);
    await message('user', 4);
  });

  describe('getLatestAssistantMessageId', () => {
    it('finds the newest answer of that chat, not an older one, a question or a later chat', async () => {
      await message('assistant', 10, await conversation());
      await actAs(fx.teacherA);
      expect(await getLatestAssistantMessageId(conversationId)).toBe(lastAnswer);
    });

    it.each([
      ['another teacher', () => actAs(fx.teacherB)],
      ['a visitor', async () => actAsAnonymous()],
    ])('finds nothing for %s', async (_who, arrive) => {
      await arrive();
      expect(await getLatestAssistantMessageId(conversationId)).toBeNull();
    });

    it('answers null when the messages cannot be read', async () => {
      await actAs(fx.teacherA);
      const find = () => getLatestAssistantMessageId(conversationId);
      expect(await withFailingRequest({ table: 'ai_messages' }, find)).toBeNull();
    });
  });

  describe('submitAIFeedback', () => {
    it('saves the rating of that answer only, and a changed mind', async () => {
      await actAs(fx.teacherA);

      expect(await submitAIFeedback(firstAnswer, true)).toEqual({ success: true });
      expect(await ratings()).toEqual([true, null]);

      expect(await submitAIFeedback(firstAnswer, false)).toEqual({ success: true });
      expect(await ratings()).toEqual([false, null]);
    });

    it("leaves an answer in another teacher's chat as it was", async () => {
      await actAs(fx.teacherB);
      await submitAIFeedback(lastAnswer, true);
      expect(await ratings()).toEqual([null, null]);
    });

    // Known fault: an update that reaches no row is no error, so the action says it was saved.
    // Drop `.failing` once the action looks at what it changed.
    it.failing("does not say that a rating in another teacher's chat was saved", async () => {
      await actAs(fx.teacherB);
      expect(await submitAIFeedback(lastAnswer, true)).toMatchObject({ success: false });
    });

    it('refuses a visitor', async () => {
      await actAsAnonymous();
      expect(await submitAIFeedback(lastAnswer, true)).toEqual({
        success: false,
        error: 'Unauthorized',
      });
      expect(await ratings()).toEqual([null, null]);
    });

    it('reports a failed save without its details', async () => {
      await actAs(fx.teacherA);
      const answer = await withFailingRequest({ method: 'PATCH', table: 'ai_messages' }, () =>
        submitAIFeedback(lastAnswer, false)
      );
      expect(answer).toEqual({ success: false, error: 'Failed to save feedback' });
    });
  });
});

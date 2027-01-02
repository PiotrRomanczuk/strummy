/**
 * Who the AI chat actions turn away before they write anything (a demo
 * account, a visitor), and that a call the database rejects is reported and
 * not taken for an empty answer.
 *
 * @see app/actions/ai-conversations.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  archiveConversation,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  saveConversationMessages,
  trackAIUsage,
  updateConversationTitle,
} from './ai-conversations';

describeIfRls('AI conversations — refused and failed calls', () => {
  const service = createServiceClient();
  const users: Awaited<ReturnType<typeof createRlsUser>>[] = [];

  /** Every row of this suite goes with its account. */
  const person = async (is_development: boolean) => {
    const user = await createRlsUser(service, 'teacher', 'ai-chat', { is_development });
    users.push(user);
    return user;
  };
  const rowsOf = async (table: string, column: string, id: string) => {
    const { data, error } = await service.from(table).select('*').eq(column, id);
    if (error) throw new Error(`read ${table} failed: ${error.message}`);
    return data;
  };
  const messages = { userMessage: 'x', assistantMessage: 'y', modelId: 'rls-model' };
  type Call = [what: string, run: (id: string) => Promise<{ error?: string }>];
  const writes: Call[] = [
    ['starting a chat', (id) => createConversation({ modelId: 'rls-model', contextId: id })],
    ['renaming a chat', (id) => updateConversationTitle(id, 'x')],
    ['archiving a chat', (id) => archiveConversation(id, true)],
    ['deleting a chat', (id) => deleteConversation(id)],
    ['saving a question', (id) => saveConversationMessages({ ...messages, conversationId: id })],
  ];

  afterAll(async () => {
    const failures: string[] = [];
    for (const { userId } of users) {
      const { error } = await service.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('a demo account writes nothing, a visitor neither reads nor writes', async () => {
    const demo = await person(true);
    const chat = { profile_id: demo.id, title: 'demo', model_id: 'rls-model' };
    const id = await seedRow(service, 'ai_conversations', chat);
    const before = await rowsOf('ai_conversations', 'profile_id', demo.id);

    await actAs(demo);
    for (const [, write] of writes) {
      expect(await write(id)).toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
    }
    const tracked = trackAIUsage({ modelId: 'rls-model' });
    await expect(tracked).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);

    actAsAnonymous();
    for (const [, write] of writes) expect(await write(id)).toEqual({ error: 'Unauthorized' });
    expect(await listConversations()).toEqual({ data: [], total: 0, error: 'Unauthorized' });
    expect(await getConversation(id)).toEqual({ error: 'Unauthorized' });
    await expect(trackAIUsage({ modelId: 'rls-model' })).resolves.toBeUndefined();

    expect(await rowsOf('ai_conversations', 'profile_id', demo.id)).toEqual(before);
    expect(await rowsOf('ai_messages', 'conversation_id', id)).toEqual([]);
    expect(await rowsOf('ai_usage_stats', 'profile_id', demo.id)).toEqual([]);
  });

  describe('a call the database rejects', () => {
    const noSuchContext = { contextType: 'nonsense' as 'song' };
    const calls: Call[] = [
      ...writes,
      ['opening a chat', (id) => getConversation(id)],
      ['the list', () => listConversations(noSuchContext)],
    ];

    let owner: Awaited<ReturnType<typeof person>>;

    beforeAll(async () => {
      owner = await person(false);
      await actAs(owner);
    });

    it.each(calls)('%s: is reported, not taken for an empty answer', async (_what, run) => {
      const { error } = await run('not-an-id');
      expect(error).toEqual(expect.any(String));
      expect(error).not.toBe('Unauthorized'); // the person was let in
    });

    it('the list is empty, with the error next to it', async () => {
      const answer = await listConversations(noSuchContext);
      expect(answer).toEqual({ data: [], total: 0, error: expect.any(String) });
    });

    it('opening a chat whose messages cannot be read is an error, not a chat without messages', async () => {
      const chat = { profile_id: owner.id, title: 'own', model_id: 'rls-model' };
      const id = await seedRow(service, 'ai_conversations', chat);
      const open = () => getConversation(id);
      expect(await withFailingRequest({ method: 'GET', table: 'ai_messages' }, open)).toEqual({
        error: expect.any(String),
      });
      expect((await open()).data?.messages).toEqual([]);
    });

    // Known fault: the actions pass on the database's own words, and the chat shows them when it
    // cannot start.
    it.failing.each(calls)('%s: the text is a fixed one', async (_what, run) => {
      expect((await run('not-an-id')).error).not.toMatch(/invalid input/);
    });
  });
});

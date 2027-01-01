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
  const writes = [
    () => createConversation({ modelId: 'rls-model' }),
    (id: string) => updateConversationTitle(id, 'x'),
    (id: string) => archiveConversation(id, true),
    (id: string) => deleteConversation(id),
    (id: string) => saveConversationMessages({ ...messages, conversationId: id }),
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
    for (const write of writes) {
      expect(await write(id)).toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
    }
    const tracked = trackAIUsage({ modelId: 'rls-model' });
    await expect(tracked).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);

    actAsAnonymous();
    for (const write of writes) expect(await write(id)).toEqual({ error: 'Unauthorized' });
    expect(await listConversations()).toEqual({ data: [], total: 0, error: 'Unauthorized' });
    expect(await getConversation(id)).toEqual({ error: 'Unauthorized' });
    await expect(trackAIUsage({ modelId: 'rls-model' })).resolves.toBeUndefined();

    expect(await rowsOf('ai_conversations', 'profile_id', demo.id)).toEqual(before);
    expect(await rowsOf('ai_messages', 'conversation_id', id)).toEqual([]);
    expect(await rowsOf('ai_usage_stats', 'profile_id', demo.id)).toEqual([]);
  });

  it('a call the database rejects is reported, not taken for an empty answer', async () => {
    await actAs(await person(false));
    const list = await listConversations({ contextType: 'nonsense' as 'song' });
    expect(list).toMatchObject({ data: [], total: 0 });
    const answers: { error?: string }[] = [
      list,
      await getConversation('not-an-id'),
      await createConversation({ modelId: 'rls-model', contextId: 'not-an-id' }),
    ];
    for (const write of writes.slice(1)) answers.push(await write('not-an-id'));

    const errors = answers.map((answer) => answer.error);
    expect(errors).toEqual(answers.map(() => expect.any(String)));
    expect(errors).not.toContain('Unauthorized'); // the person was let in
  });
});

/** The import log row against the real table: its columns, checks and readers. */
import '@/tests/helpers/no-log-persist';

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';
import { logShortcutImport } from './shortcut-import-log';

describeIfRls('logShortcutImport on the real database', () => {
  let fx: TwoTeacherFixture;
  const token = `rls-import-log-${Date.now().toString(36)}`;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('apple_shortcut_song_import_log').delete().eq('song_title', token);
    await fx.cleanup();
  });

  it.each([
    ['success', 'shortcut', 201],
    ['duplicate', 'api', 409],
    ['error', 'shortcut', 502],
  ] as const)('stores a %s attempt', async (status, source, http_status) => {
    await logShortcutImport({
      user_id: fx.teacherA.userId,
      song_title: token,
      status,
      source,
      http_status,
    });

    const { data } = await fx.service
      .from('apple_shortcut_song_import_log')
      .select('user_id, source, http_status')
      .eq('song_title', token)
      .eq('status', status);
    expect(data).toEqual([{ user_id: fx.teacherA.userId, source, http_status }]);
  });
});

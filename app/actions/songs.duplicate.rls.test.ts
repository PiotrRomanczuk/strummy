/**
 * Copying a song from its page (`duplicateSongAction`) on the real database:
 * what the copy takes over, what it starts afresh, and that a copy which is not
 * complete does not stay in the library. Whose song the copy is:
 * lib/testing/rls/songs-author.rls.test.ts.
 *
 * @see app/actions/songs.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { duplicateSongAction } from './songs';

describeIfRls('duplicating a song', () => {
  const token = `copy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const title = rlsSongTitle(token);
  const FAILED = { success: false, error: 'Failed to duplicate song' };
  let fx: TwoTeacherFixture;
  let demoTeacher: Awaited<ReturnType<typeof createRlsUser>>;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let original: string;

  const rowsOf = async (table: 'songs' | 'song_sections', column: string, value: string) => {
    const { data, error } = await fx.service.from(table).select('*').eq(column, value);
    if (error) throw new Error(`read ${table} failed: ${error.message}`);
    return data;
  };
  const copies = () => rowsOf('songs', 'title', `Copy of ${title}`);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoTeacher = await createRlsUser(fx.service, 'teacher', token);
    admin = await createRlsUser(fx.service, 'admin', token, { is_development: false });
    original = await seedRow(fx.service, 'songs', {
      title,
      author: 'RLS author',
      created_by: fx.teacherA.id,
      is_draft: false,
      tempo: 96,
      key: 'Am',
      exercise_topic: 'warmup',
      exercise_key: token,
      recording_queued_at: '2026-01-01T00:00:00Z',
      recorded_at: '2026-01-02T00:00:00Z',
    });
    const section = { song_id: original, chords: ['Am', 'G'] };
    await seedRow(fx.service, 'song_sections', {
      ...section,
      section_type: 'intro',
      order_position: 1,
      tab_notation: 'e|--0--|',
    });
    await seedRow(fx.service, 'song_sections', {
      ...section,
      section_type: 'verse',
      section_number: 2,
      order_position: 2,
      lyrics: 'first line',
      notes: 'slowly',
    });
  }, 60_000);

  afterEach(async () => {
    revalidatedPaths.length = 0;
    const { error } = await fx.service.from('songs').delete().eq('title', `Copy of ${title}`);
    if (error) throw new Error(`copies: ${error.message}`);
  });

  afterAll(async () => {
    if (!fx) return;
    await cleanUpAll(fx, [demoTeacher, admin], async () => {
      const { error } = await fx.service.from('songs').delete().eq('title', title);
      if (error) throw new Error(`songs: ${error.message}`);
    });
  }, 60_000);

  it('the copy is a draft with every field and section; recording and exercise key start afresh', async () => {
    const [source] = await rowsOf('songs', 'id', original);
    const sourceSections = await rowsOf('song_sections', 'song_id', original);
    await actAs(fx.teacherA);

    const result = await duplicateSongAction(original);

    const [copy, ...more] = await copies();
    expect(more).toEqual([]);
    expect(result).toEqual({ success: true, id: copy.id });
    expect(copy.id).not.toBe(original);
    for (const column of ['created_at', 'updated_at']) {
      expect(Date.parse(copy[column])).toBeGreaterThan(Date.parse(source[column]));
    }
    expect(copy).toEqual({
      ...source,
      title: `Copy of ${title}`,
      is_draft: true,
      exercise_key: null,
      recording_queued_at: null,
      recorded_at: null,
      // The database's own columns (both times are checked above).
      id: copy.id,
      created_at: copy.created_at,
      updated_at: copy.updated_at,
      search_vector: copy.search_vector,
    });
    const content = (sections: Record<string, unknown>[]) =>
      sections
        .map((row) => ({ ...row, id: null, song_id: null, created_at: null }))
        .sort((a, b) => Number(a.order_position) - Number(b.order_position));
    expect(sourceSections).toHaveLength(2);
    expect(content(await rowsOf('song_sections', 'song_id', copy.id))).toEqual(
      content(sourceSections)
    );
    // The original keeps its state and its sections.
    expect(await rowsOf('songs', 'id', original)).toEqual([source]);
    expect(await rowsOf('song_sections', 'song_id', original)).toEqual(sourceSections);
    expect(revalidatedPaths).toEqual(['/dashboard/songs']);
  });

  it("an admin copies another person's song from the bin, with its section; the copy is not in the bin", async () => {
    const binned = await seedRow(fx.service, 'songs', {
      title,
      author: 'RLS author',
      created_by: fx.teacherA.id,
      deleted_at: '2026-01-03T00:00:00Z',
    });
    await seedRow(fx.service, 'song_sections', {
      song_id: binned,
      section_type: 'outro',
      order_position: 3,
    });
    await actAs(admin);

    const result = await duplicateSongAction(binned);

    expect(result).toEqual({ success: true, id: expect.any(String) });
    expect(await copies()).toEqual([
      expect.objectContaining({ id: result.id, deleted_at: null, created_by: admin.id }),
    ]);
    expect(await rowsOf('song_sections', 'song_id', String(result.id))).toEqual([
      expect.objectContaining({ section_type: 'outro', order_position: 3 }),
    ]);
  });

  it('a student and a demo account copy nothing', async () => {
    await actAs(fx.studentA1);
    expect(await duplicateSongAction(original)).toEqual({ success: false, error: 'Unauthorized' });
    await actAs(demoTeacher);
    await expect(duplicateSongAction(original)).rejects.toThrow(TEST_ACCOUNT_MUTATION_ERROR);
    expect(await copies()).toEqual([]);
  });

  it('a song that does not exist is reported as not found', async () => {
    await actAs(fx.teacherA);
    expect(await duplicateSongAction('00000000-0000-4000-8000-000000000000')).toEqual({
      success: false,
      error: 'Song not found',
    });
  });

  it('a copy that cannot be saved is reported', async () => {
    await actAs(fx.teacherA);
    const failing = { method: 'POST', table: 'songs' };
    expect(await withFailingRequest(failing, () => duplicateSongAction(original))).toEqual(FAILED);
    expect(await copies()).toEqual([]);
    expect(revalidatedPaths).toEqual([]);
  });

  it.each([
    ['read', 'GET'],
    ['saved', 'POST'],
  ])('a copy whose sections cannot be %s goes to the bin', async (_what, method) => {
    await actAs(fx.teacherA);
    const failing = { method, table: 'song_sections' };
    expect(await withFailingRequest(failing, () => duplicateSongAction(original))).toEqual(FAILED);
    expect(await copies()).toEqual([expect.objectContaining({ deleted_at: expect.any(String) })]);
    expect(revalidatedPaths).toEqual([]);
  });
});

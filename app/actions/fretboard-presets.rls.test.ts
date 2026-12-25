/**
 * Saved fretboard views through the real server actions, under real sessions,
 * on the real database: everyone keeps, lists and deletes only their own.
 *
 * @see app/actions/fretboard-presets.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  deleteFretboardPreset,
  listFretboardPresets,
  saveFretboardPreset,
} from './fretboard-presets';

const BLUES = '?key=E&mode=scale&scale=blues';
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describeIfRls('fretboard preset actions — own presets only, on the real database', () => {
  let fx: TwoTeacherFixture;

  /** Save as the signed-in user and return the stored preset. */
  const save = async (name: string, query = BLUES) => {
    const result = await saveFretboardPreset({ name, query });
    if ('error' in result) throw new Error(`save failed: ${result.error}`);
    return result.data;
  };
  const listed = async () => {
    const result = await listFretboardPresets();
    if ('error' in result) throw new Error(`list failed: ${result.error}`);
    return result.presets;
  };
  const rowsOf = async (user: { id: string }) => {
    const { data, error } = await fx.service
      .from('fretboard_presets')
      .select('id, name, query')
      .eq('profile_id', user.id);
    if (error) throw new Error(error.message);
    return data;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts may not write; studentB1 stays one.
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  // The accounts' presets go with their profiles (on delete cascade).
  afterAll(() => fx?.cleanup());

  it('gives an anonymous visitor nothing to list, save or delete', async () => {
    actAsAnonymous();
    await expect(listFretboardPresets()).resolves.toEqual({ presets: [] });
    await expect(saveFretboardPreset({ name: 'Anon', query: BLUES })).resolves.toEqual({
      error: 'Unauthorized',
    });
    await expect(deleteFretboardPreset(MISSING_ID)).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('saves for the caller, whoever the payload names as the owner', async () => {
    await actAs(fx.studentA1);
    const result = await saveFretboardPreset({
      name: '  Pentatonika – żółć  ',
      query: BLUES,
      profile_id: fx.teacherA.id,
      id: MISSING_ID,
    });
    if ('error' in result) throw new Error(result.error);
    expect(result.data).toMatchObject({ name: 'Pentatonika – żółć', query: BLUES });
    expect(result.data.id).not.toBe(MISSING_ID);
    expect(await rowsOf(fx.studentA1)).toEqual([result.data]);
    expect(await rowsOf(fx.teacherA)).toEqual([]);
  });

  it('lists only the caller’s presets, newest first, two of one name included', async () => {
    await actAs(fx.teacherA);
    const first = await save('Lekcja');
    const second = await save('Lekcja', '?key=A&mode=off');
    expect(await listed()).toEqual([second, first]);

    await actAs(fx.studentA1);
    expect((await listed()).map((preset) => preset.name)).toEqual(['Pentatonika – żółć']);
  });

  it('leaves a preset alone when its owner’s teacher or student tries to delete it', async () => {
    const [ofStudent] = await rowsOf(fx.studentA1);
    const ofTeacher = await rowsOf(fx.teacherA);

    await actAs(fx.teacherA);
    await deleteFretboardPreset(ofStudent.id);
    await actAs(fx.studentA1);
    for (const preset of ofTeacher) await deleteFretboardPreset(preset.id);

    expect(await rowsOf(fx.studentA1)).toEqual([ofStudent]);
    expect(await rowsOf(fx.teacherA)).toHaveLength(2);
  });

  it('deletes the chosen one of two presets with the same name, and again without harm', async () => {
    await actAs(fx.teacherA);
    const [second, first] = await listed();
    await expect(deleteFretboardPreset(second.id)).resolves.toEqual({ data: true });
    await expect(deleteFretboardPreset(second.id)).resolves.toEqual({ data: true });
    expect(await listed()).toEqual([first]);
  });

  it('stores a name and a view of exactly the longest allowed length, and nothing longer', async () => {
    await actAs(fx.teacherA);
    const before = await rowsOf(fx.teacherA);
    const longest = await save('ż'.repeat(60), `?${'a'.repeat(299)}`);
    expect(longest.name).toHaveLength(60);
    expect(longest.query).toHaveLength(300);

    for (const input of [
      { name: 'x'.repeat(61), query: BLUES },
      { name: 'x', query: `?${'a'.repeat(300)}` },
      { name: '   ', query: BLUES },
      { name: 'x', query: 'key=E' },
      { name: 'x' },
      null,
    ]) {
      expect(await saveFretboardPreset(input)).toEqual({ error: expect.any(String) });
    }
    await expect(deleteFretboardPreset('not-a-uuid')).resolves.toEqual({ error: 'Invalid id' });
    expect(await rowsOf(fx.teacherA)).toHaveLength(before.length + 1);
  });

  it('says so when the database refuses a preset (a NUL character in the name)', async () => {
    await actAs(fx.teacherA);
    const before = await rowsOf(fx.teacherA);
    await expect(saveFretboardPreset({ name: 'a\u0000b', query: BLUES })).resolves.toEqual({
      error: 'Could not save the preset',
    });
    expect(await rowsOf(fx.teacherA)).toEqual(before);
  });

  it('lets a demo account look but not save or delete', async () => {
    const { data } = await fx.service
      .from('fretboard_presets')
      .insert({ profile_id: fx.studentB1.id, name: 'Demo', query: BLUES })
      .select('id, name, query')
      .single();
    await actAs(fx.studentB1);
    const refused = { error: TEST_ACCOUNT_MUTATION_ERROR };
    await expect(saveFretboardPreset({ name: 'x', query: BLUES })).resolves.toEqual(refused);
    await expect(deleteFretboardPreset(data!.id)).resolves.toEqual(refused);
    expect(await listed()).toEqual([data]);
  });

  describe('when the presets table does not answer', () => {
    /** The real stack for everything (session, profile) but this one table. */
    const breakPresetsTable = () => {
      const real = globalThis.fetch;
      jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.includes('/rest/v1/fretboard_presets')) return real(input, init);
        return new Response(JSON.stringify({ message: 'down' }), { status: 500 });
      });
    };
    afterEach(() => jest.restoreAllMocks());

    it('reports a failed list as an error, not as "no presets"', async () => {
      await actAs(fx.teacherA);
      breakPresetsTable();
      await expect(listFretboardPresets()).resolves.toEqual({
        error: 'Could not load the presets',
      });
    });

    it('reports a failed delete and keeps the preset', async () => {
      await actAs(fx.teacherA);
      const [preset] = await listed();
      breakPresetsTable();
      await expect(deleteFretboardPreset(preset.id)).resolves.toEqual({
        error: 'Could not delete the preset',
      });
      jest.restoreAllMocks();
      expect(await listed()).toContainEqual(preset);
    });
  });
});

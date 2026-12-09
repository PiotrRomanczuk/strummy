/**
 * Song proposals decided through the real server actions (SNG-15 #1117, genre proposals #1293): `decideSuggestion`
 * and `acceptConfidentSuggestions` run as a signed-in admin / teacher / student against the dev stack.
 *
 * The table policies are in song-suggestions.rls.test.ts. This suite proves the app flow on top: only an admin can
 * decide, an accepted proposal lands in an empty field and nowhere else, a proposal for a field that was filled
 * meanwhile goes stale without overwriting, a decided proposal cannot be applied twice, and a rejection never
 * touches the song. The bulk action is only exercised for who may call it (it would act on every open proposal
 * of the shared dev stack).
 */

import { acceptConfidentSuggestions, decideSuggestion } from '@/app/actions/song-suggestions';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('song suggestions — decided through the app actions', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `sugg-act-${Date.now()}`);
  }, 30_000);

  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    // songs -> song_suggestions cascade.
    await fx?.cleanup();
  });

  async function propose(label: string, field: 'category' | 'level', value: string) {
    const songId = await fx.seedSong(label);
    const { data, error } = await fx.service
      .from('song_suggestions')
      .insert({ song_id: songId, field, value, confidence: 0.9, source: 'catalog:same-artist' })
      .select('id')
      .single();
    if (error || !data) throw new Error(`insert song_suggestions failed: ${error?.message}`);
    return { songId, id: data.id as string };
  }

  const state = async (songId: string, id: string) => {
    const song = await fx.service.from('songs').select('category, level').eq('id', songId).single();
    const row = await fx.service
      .from('song_suggestions')
      .select('status, decided_by')
      .eq('id', id)
      .single();
    return { song: song.data, suggestion: row.data };
  };

  it.each(['teacherA', 'studentA1'] as const)(
    '%s cannot decide a proposal; the song and the proposal stay as they were',
    async (who) => {
      const { songId, id } = await propose(`sugg-act-deny-${who}`, 'category', 'Rock');
      await actAs(fx[who]);
      expect(await decideSuggestion({ id, accept: true })).toEqual({
        ok: false,
        error: 'forbidden',
      });
      expect(await acceptConfidentSuggestions({ minConfidence: 0.8 })).toEqual({
        ok: false,
        error: 'forbidden',
      });
      const after = await state(songId, id);
      expect(after.song?.category).toBeNull();
      expect(after.suggestion?.status).toBe('pending');
    }
  );

  it('an admin accepts a genre proposal: it is written into the empty field and the decision is recorded', async () => {
    const { songId, id } = await propose('sugg-act-accept', 'category', 'Rock');
    await actAs(admin);
    expect(await decideSuggestion({ id, accept: true })).toEqual({
      ok: true,
      decision: 'accepted',
    });
    const after = await state(songId, id);
    expect(after.song?.category).toBe('Rock');
    expect(after.suggestion).toEqual({ status: 'accepted', decided_by: admin.id });
  });

  it('a decided proposal cannot be applied twice', async () => {
    const { id } = await propose('sugg-act-twice', 'category', 'Folk');
    await actAs(admin);
    expect(await decideSuggestion({ id, accept: true })).toEqual({
      ok: true,
      decision: 'accepted',
    });
    expect(await decideSuggestion({ id, accept: true })).toEqual({ ok: false, error: 'not-found' });
  });

  it('a rejection records the decision and leaves the song alone', async () => {
    const { songId, id } = await propose('sugg-act-reject', 'category', 'Jazz');
    await actAs(admin);
    expect(await decideSuggestion({ id, accept: false })).toEqual({
      ok: true,
      decision: 'rejected',
    });
    const after = await state(songId, id);
    expect(after.song?.category).toBeNull();
    expect(after.suggestion?.status).toBe('rejected');
  });

  it('a proposal whose field was filled meanwhile goes stale and does not overwrite it', async () => {
    const { songId, id } = await propose('sugg-act-stale', 'level', 'advanced');
    const filled = await fx.service.from('songs').update({ level: 'beginner' }).eq('id', songId);
    expect(filled.error).toBeNull();
    await actAs(admin);
    expect(await decideSuggestion({ id, accept: true })).toEqual({ ok: true, decision: 'stale' });
    const after = await state(songId, id);
    expect(after.song?.level).toBe('beginner');
    expect(after.suggestion?.status).toBe('stale');
  });

  it('rejects malformed input', async () => {
    await actAs(admin);
    expect(await decideSuggestion({ id: 'nope', accept: true })).toEqual({
      ok: false,
      error: 'invalid',
    });
    expect(await acceptConfidentSuggestions({ minConfidence: 0.1 })).toEqual({
      ok: false,
      error: 'invalid',
    });
  });
});

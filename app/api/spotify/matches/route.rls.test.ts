/**
 * spotify_matches on the real database: the table is the admin's. A teacher,
 * a student and a visitor read nothing and write nothing straight from a client.
 *
 * @see supabase/migrations/20261223235000_spotify_matches_admin_only.sql
 */
import {
  createSignedInRlsUser,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

describeIfRls('spotify_matches — admin only', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let song: string;
  let matchId: string;

  const match = (songId: string, track: string) => ({
    song_id: songId,
    track_id: track,
    track_name: 'RLS match',
    artist_name: 'RLS fixture',
    url: `https://open.spotify.com/track/${track}`,
    confidence_score: 50,
    search_query: 'rls',
  });
  const status = async () => {
    const { data } = await fx.service
      .from('spotify_matches')
      .select('status')
      .eq('id', matchId)
      .single();
    return data?.status;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `matches-${Date.now().toString(36)}`);
    song = await fx.seedSong('spotify-matches');
    const { data, error } = await fx.service
      .from('spotify_matches')
      .insert(match(song, 'rls-track-1'))
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed spotify_matches failed: ${error?.message}`);
    matchId = data.id;
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Matches go with their song (fixture cleanup); the admin is this suite's own.
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it.each(['teacherA', 'studentA1'] as const)('%s reads and changes nothing', async (who) => {
    const client = fx[who].client;

    const read = await client.from('spotify_matches').select('id').eq('song_id', song);
    const write = await client.from('spotify_matches').insert(match(song, `rls-track-${who}`));
    const update = await client
      .from('spotify_matches')
      .update({ status: 'approved' })
      .eq('id', matchId)
      .select('id');

    expect(read.data).toEqual([]);
    expect(write.error?.code).toBe('42501');
    expect(update.data ?? []).toEqual([]);
    expect(await status()).toBe('pending');
    const { data: rows } = await fx.service
      .from('spotify_matches')
      .select('id')
      .eq('song_id', song);
    expect(rows).toHaveLength(1);
  });

  it('the admin reads and reviews the match', async () => {
    const read = await admin.client.from('spotify_matches').select('id').eq('song_id', song);
    const update = await admin.client
      .from('spotify_matches')
      .update({ status: 'rejected' })
      .eq('id', matchId)
      .select('id');

    expect(read.data).toEqual([{ id: matchId }]);
    expect(update.data).toEqual([{ id: matchId }]);
    expect(await status()).toBe('rejected');
  });
});

/**
 * The song form against the real database: what the form lets through also saves, and a song is "already in the
 * library" only when title and artist are really the same. (The release year has its own suite.)
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createSongAction } from '@/app/actions/song-form';
import { checkSongDuplicate } from '@/app/actions/songs';
import { GET as searchSongs } from '@/app/api/song/search/route';
import { SongFieldsSchema } from '@/schemas/SongFormSchema';
import { Constants } from '@/types/database.types';

import { apiRequest, readResponse } from './api-request';
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

const mockRedirect = jest.fn();
jest.mock('next/navigation', () => ({ redirect: (url: string) => mockRedirect(url) }));

const token = `form-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

describeIfRls('the song form and the database agree', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let song: string;

  /** Saves the way the form does; true when a new song was added. */
  const add = async (title: string, author = 'RLS') => {
    const form = new FormData();
    for (const [name, value] of Object.entries({ title, author, level: 'beginner' })) {
      form.set(name, value);
    }
    const state = await createSongAction({}, form);
    if (state?.errors) expect(state.errors).toEqual({ _form: 'duplicate' });
    return !state?.errors;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', 'song-form-limits');
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    song = await fx.seedSong('form-limits');
    await actAs(fx.teacherA);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const { error } = await fx.service.from('songs').delete().like('title', `%${token}%`);
    if (error) throw new Error(`songs cleanup failed: ${error.message}`);
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it.each([
    ['capo_fret', [-1, 0, 20, 21]],
    ['tempo', [0, 19, 20, 300, 301]],
    ['time_signature', [0, 1, 16, 17]],
  ] as const)('%s: both take and refuse the same values', async (field, values) => {
    for (const value of values) {
      const { error } = await fx.teacherA.client
        .from('songs')
        .update({ [field]: value })
        .eq('id', song);
      const byForm = SongFieldsSchema.shape[field].safeParse(value).success;
      expect([field, value, byForm]).toEqual([field, value, error === null]);
    }
  });

  it('the generated list of keys is the list the database takes', async () => {
    for (const key of Constants.public.Enums.music_key) {
      const { error } = await fx.teacherA.client.from('songs').update({ key }).eq('id', song);
      expect([key, error]).toEqual([key, null]);
    }
  });

  it.each([
    ['A_', 'AB'],
    ['A%', 'A long name'],
    ['A*', 'Another'],
    ['a.b', 'aXb'],
    ['Hey (live)?', 'Hey live'],
    ['AC\\DC', 'ACDC'],
    ['[Intro] ^x$ {2} |', 'Intro x 2'],
  ])('%p is not %p: both can be added, each only once', async (one, other) => {
    const title = (name: string) => rlsSongTitle(`${token} ${name}`);

    expect(await add(title(other))).toBe(true);
    expect(await add(title(one))).toBe(true);
    // Again in capitals, with spaces around: the same song.
    expect(await add(`  ${title(one).toUpperCase()} `)).toBe(false);
    expect(await add(title(one), 'Somebody else')).toBe(true);
    expect(await checkSongDuplicate({ title: title(one), author: 'rls' })).toMatchObject({
      exists: true,
      existingTitle: title(one),
    });
  });

  it('the duplicate warning of the form never points at a deleted song, for an admin either', async () => {
    const title = rlsSongTitle(`${token} deleted`);
    const values = { title, author: 'RLS', deleted_at: new Date().toISOString() };
    const { error } = await fx.service.from('songs').insert(values);
    expect(error).toBeNull();

    await actAs(admin);
    const request = apiRequest(`/api/song/search?q=${encodeURIComponent(title)}&author=RLS`);
    const { status, json } = await readResponse<{ songs: unknown[] }>(await searchSongs(request));
    expect([status, json.songs]).toEqual([200, []]);
  });
});

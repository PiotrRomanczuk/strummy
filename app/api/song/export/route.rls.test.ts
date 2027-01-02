/**
 * GET /api/song/export on the real database: which songs an admin's export
 * holds, and that a spreadsheet can open the CSV safely.
 *
 * Every song seeded here carries one token in its author, and every export asks
 * for that author, so songs of other suites never show up.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  seedRow,
} from '@/lib/testing/rls';
import { apiRequest } from '@/lib/testing/rls/api-request';
import { GET } from './route';

type ExportedSong = { title: string; author: string; level: string; key: string };

describeIfRls('GET /api/song/export as an admin', () => {
  const service = createServiceClient();
  const token = `export-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const songs = {
    zulu: { title: `Zulu ${token}`, author: token, level: 'advanced', key: 'Em' },
    alpha: {
      title: `Alpha "hello" ${token}`,
      author: token,
      level: 'beginner',
      key: 'C',
      chords: 'C, G',
    },
    formula: {
      title: `=HYPERLINK("http://x","y") ${token}`,
      author: `@cmd ${token}`,
      level: 'beginner',
      key: 'G',
      chords: '-1+2',
    },
    inTheBin: {
      title: `Binned ${token}`,
      author: token,
      level: 'beginner',
      key: 'C',
      deleted_at: new Date().toISOString(),
    },
  };
  const ids: string[] = [];
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;

  const exportSongs = (query: Record<string, string> = {}) =>
    GET(apiRequest(`/api/song/export?${new URLSearchParams({ author: token, ...query })}`));
  const exportedTitles = async (query: Record<string, string>) =>
    ((await (await exportSongs(query)).json()) as ExportedSong[]).map((song) => song.title);

  beforeAll(async () => {
    admin = await createRlsUser(service, 'admin', 'song-export');
    for (const song of Object.values(songs)) ids.push(await seedRow(service, 'songs', song));
    await actAs(admin);
  }, 60_000);

  afterAll(async () => {
    if (ids.length > 0) await service.from('songs').delete().in('id', ids);
    if (admin) await service.auth.admin.deleteUser(admin.userId);
  });

  it('is JSON by default: the matching songs by title, without the bin', async () => {
    const response = await exportSongs();

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    const exported = (await response.json()) as ExportedSong[];
    expect(exported).toHaveLength(3);
    expect(exported).toContainEqual(expect.objectContaining(songs.formula));
    expect(exported.filter((song) => song.author === token)).toEqual([
      expect.objectContaining(songs.alpha),
      expect.objectContaining(songs.zulu),
    ]);
  });

  it('keeps only the asked level or key', async () => {
    expect(await exportedTitles({ level: 'advanced' })).toEqual([songs.zulu.title]);
    expect(await exportedTitles({ key: 'C' })).toEqual([songs.alpha.title]);
  });

  it('writes CSV as an attachment: a header and one line per song, quotes doubled', async () => {
    const response = await exportSongs({ format: 'csv', key: 'C' });

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/csv');
    expect(response.headers.get('Content-Disposition')).toBe('attachment; filename="songs.csv"');
    const lines = (await response.text()).split('\n');
    expect(lines).toEqual([
      'title,author,level,key,chords,ultimate_guitar_link,created_at',
      expect.stringMatching(
        `^"Alpha ""hello"" ${token}","${token}","beginner","C","C, G",,"\\d{4}-\\d{2}-\\d{2}T[^"]+"$`
      ),
    ]);
  });

  it('neutralises every CSV cell that a spreadsheet would run as a formula', async () => {
    const csv = await (await exportSongs({ format: 'csv', key: 'G' })).text();

    expect(csv).toContain(
      `"'=HYPERLINK(""http://x"",""y"") ${token}","'@cmd ${token}","beginner","G","'-1+2"`
    );
  });

  it('gives the data for a PDF as JSON, with the count and the filters used', async () => {
    const response = await exportSongs({ format: 'pdf', level: 'beginner' });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      songs: expect.arrayContaining([expect.objectContaining(songs.alpha)]),
      metadata: { total: 2, filters: { level: 'beginner', author: token } },
    });
  });

  it('refuses a format it does not know with 400', async () => {
    expect((await exportSongs({ format: 'xlsx' })).status).toBe(400);
  });
});

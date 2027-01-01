/**
 * Imports from the owner's own accounts on the real database: the Drive folder
 * (`drive-sync`, `create-from-spotify`) and what plays on Spotify
 * (`send-to-strummy`, the only one that takes an API key). An admin imports; a
 * teacher is refused and nothing is written.
 *
 * Only the external services are faked: the Drive listing and Spotify.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { POST as createFromSpotify } from '@/app/api/admin/drive-videos/create-from-spotify/route';
import { POST as sendToStrummy } from '@/app/api/spotify/send-to-strummy/route';
import { listFilesInFolder } from '@/lib/services/google-drive-service-account';
import { getAudioFeatures, getTrack } from '@/lib/spotify';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  type SeededUser,
} from '@/lib/testing/rls';
import { apiRequest, readResponse, seedApiKey } from '@/lib/testing/rls/api-request';
import { GET as previewSync, POST as runSync } from './route';

jest.mock('@/lib/services/google-drive-service-account', () => ({
  listFilesInFolder: jest.fn(),
  findFolderByName: jest.fn(),
}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn(), getAudioFeatures: jest.fn() }));
jest.mock('@/lib/spotify-user', () => ({ getCurrentlyPlaying: jest.fn() }));

type Actor = Omit<SeededUser, 'client'>;

describeIfRls("imports from the owner's accounts on the real database", () => {
  let service: ReturnType<typeof createServiceClient>;
  let admin: Actor;
  let teacher: Actor;
  let songId: string;
  const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const importedTitle = rlsSongTitle(`import-${token}`);
  const file = {
    id: `rls-drive-${token}`,
    name: `${token}.mp4`,
    mimeType: 'video/mp4',
    size: 1,
    createdTime: null,
    thumbnailLink: null,
    webViewLink: null,
  };

  const sync = () =>
    runSync(
      apiRequest('/api/admin/drive-sync', {
        body: { action: 'accept-selected', folderId: 'rls', overrides: { [file.id]: songId } },
      })
    );
  const fromSpotify = () =>
    createFromSpotify(
      apiRequest('/api/admin/drive-videos/create-from-spotify', {
        body: {
          spotifyTrackId: token,
          driveFileId: file.id,
          videoMetadata: { filename: file.name, parsed: null },
        },
      })
    );
  const send = (bearer?: string) =>
    sendToStrummy(apiRequest('/api/spotify/send-to-strummy', { method: 'POST', bearer }));

  const importedSongs = async () => {
    const { data, error } = await service
      .from('songs')
      .select('id, created_by')
      .eq('title', importedTitle);
    if (error) throw new Error(`read songs failed: ${error.message}`);
    return data;
  };
  const videos = async () => {
    const { data, error } = await service
      .from('song_videos')
      .select('song_id, uploaded_by')
      .eq('google_drive_file_id', file.id);
    if (error) throw new Error(`read videos failed: ${error.message}`);
    return data;
  };
  const removeImported = async () => {
    const removedVideos = await service
      .from('song_videos')
      .delete()
      .eq('google_drive_file_id', file.id);
    if (removedVideos.error) throw new Error(`videos: ${removedVideos.error.message}`);
    const removedSongs = await service.from('songs').delete().eq('title', importedTitle);
    if (removedSongs.error) throw new Error(`songs: ${removedSongs.error.message}`);
    const removedLog = await service
      .from('apple_shortcut_song_import_log')
      .delete()
      .eq('spotify_track_id', token);
    if (removedLog.error) throw new Error(`import log: ${removedLog.error.message}`);
  };

  beforeAll(async () => {
    service = createServiceClient();
    admin = await createRlsUser(service, 'admin', `import-${token}`, { is_development: false });
    teacher = await createRlsUser(service, 'teacher', `import-${token}`, {
      is_development: false,
    });
    songId = await seedRow(service, 'songs', { title: rlsSongTitle(`drive-${token}`) });
  }, 60_000);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(listFilesInFolder).mockResolvedValue([file] as never);
    jest.mocked(getCurrentlyPlaying).mockResolvedValue({
      id: token,
      title: importedTitle,
      artist: 'RLS artist',
    } as never);
    jest.mocked(getAudioFeatures).mockRejectedValue(new Error('not available'));
    jest.mocked(getTrack).mockResolvedValue({
      id: token,
      name: importedTitle,
      artists: [{ name: 'RLS artist' }],
      album: { name: 'RLS album', images: [], release_date: '1999-01-01' },
      external_urls: { spotify: `https://open.spotify.com/track/${token}` },
      duration_ms: 1000,
    } as never);
  });

  afterEach(removeImported);

  afterAll(async () => {
    const failures: string[] = [];
    if (songId) {
      const { error } = await service.from('songs').delete().eq('id', songId);
      if (error) failures.push(`song: ${error.message}`);
    }
    for (const person of [admin, teacher]) {
      if (!person) continue;
      const { error } = await service.auth.admin.deleteUser(person.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('refuses a teacher everywhere, before Drive or Spotify is read', async () => {
    const { key } = await seedApiKey(service, teacher.userId, `import-${token}`);
    await actAs(teacher);
    const answers = [
      await previewSync(apiRequest('/api/admin/drive-sync?folderId=rls')),
      await sync(),
      await fromSpotify(),
      await send(),
    ];
    actAsAnonymous();
    answers.push(await send(key));

    expect(answers.map((answer) => answer.status)).toEqual([403, 403, 403, 403, 403]);
    for (const read of [listFilesInFolder, getTrack, getCurrentlyPlaying]) {
      expect(read).not.toHaveBeenCalled();
    }
    expect(await videos()).toEqual([]);
    expect(await importedSongs()).toEqual([]);
  });

  it('an admin links a Drive video to the chosen song', async () => {
    await actAs(admin);
    expect(await readResponse(await sync())).toEqual({
      status: 200,
      json: { success: true, inserted: 1, action: 'accept-selected' },
    });
    expect(await videos()).toEqual([{ song_id: songId, uploaded_by: admin.userId }]);
  });

  it('an admin creates a song from Spotify together with its Drive video', async () => {
    await actAs(admin);
    expect((await fromSpotify()).status).toBe(200);
    const [song] = await importedSongs();
    expect(song.created_by).toBe(admin.id);
    expect(await videos()).toEqual([{ song_id: song.id, uploaded_by: admin.userId }]);
  });

  it("an admin's Shortcut (API key) adds the song that is playing", async () => {
    const { key } = await seedApiKey(service, admin.userId, `import-${token}`);
    actAsAnonymous();
    expect((await send(key)).status).toBe(201);
    expect(await importedSongs()).toEqual([{ id: expect.any(String), created_by: admin.id }]);
  });
});

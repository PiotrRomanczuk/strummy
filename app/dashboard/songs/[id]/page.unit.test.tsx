/** Which parts of the song page are queried and passed on: with the extras off, a hidden part is not. */
import SongDetailPage from './page';
import { getRelatedSongs, getSongLearners } from '@/lib/services/song-detail-queries';

const mockFlags = { songExtras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_SONG_EXTRAS() {
    return mockFlags.songExtras;
  },
}));

const SONG = { id: 'song-1', title: 'Wonderwall', level: 'beginner', created_by: 'teacher-1' };
const mockRoles = { isAdmin: false, profileId: 'teacher-1' };
const RELATED = [{ id: 'song-2', title: 'Blackbird', author: null, songKey: 'D' }];

jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const query = {
      select: () => query,
      eq: () => query,
      is: () => query,
      single: async () => ({ data: SONG, error: null }),
      order: async () => ({ data: [], error: null }),
    };
    return { from: () => query };
  },
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => ({
    isTeacher: true,
    isStudent: false,
    ...mockRoles,
  }),
}));
jest.mock('@/lib/services/song-detail-queries', () => ({
  getRelatedSongs: jest.fn(async () => RELATED),
  getSongLearners: jest.fn(async () => []),
  getSongUsageStats: jest.fn(async () => ({})),
  getViewerSongEntry: jest.fn(async () => null),
}));
jest.mock('@/lib/services/data-quality-queries', () => ({ getSongQuality: async () => null }));
jest.mock('@/lib/services/lesson-form-data', () => ({ getStudentOptions: async () => [] }));
jest.mock('@/components/songs/SongDetail', () => ({ SongDetail: () => null }));
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: '' }));

const propsOfDetail = async () => {
  const page = await SongDetailPage({ params: Promise.resolve({ id: SONG.id }) });
  return page.props.children.props;
};

describe('song page: extras', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does not query the related songs while the extras are off', async () => {
    mockFlags.songExtras = false;
    const props = await propsOfDetail();
    expect(props.related).toEqual([]);
    expect(getRelatedSongs).not.toHaveBeenCalled();
    expect(getSongLearners).toHaveBeenCalledWith(SONG.id);
  });

  it('brings them back with the flag', async () => {
    mockFlags.songExtras = true;
    const props = await propsOfDetail();
    expect(props.related).toEqual(RELATED);
    expect(getRelatedSongs).toHaveBeenCalledWith(SONG.id, SONG.level);
  });
});

describe('song page: who edits', () => {
  it.each([
    ['the teacher who added the song', { isAdmin: false, profileId: 'teacher-1' }, true],
    ['another teacher', { isAdmin: false, profileId: 'teacher-2' }, false],
    ['an admin', { isAdmin: true, profileId: 'teacher-2' }, true],
  ])('%s', async (_who, roles, canEdit) => {
    Object.assign(mockRoles, roles);
    expect((await propsOfDetail()).canEdit).toBe(canEdit);
  });
});

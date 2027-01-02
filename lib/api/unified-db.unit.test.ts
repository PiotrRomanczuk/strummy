/** What each call of the unified API sends to the database router. */
jest.mock('./database-router', () => ({
  dbRouter: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
    getEndpointInfo: jest.fn(() => ({ isLocal: true })),
    refreshEndpoint: jest.fn(),
  },
}));

import { dbRouter } from './database-router';
import { db, unifiedDB } from './unified-db';

const router = dbRouter as jest.Mocked<typeof dbRouter>;
const answer = (data: unknown) => ({ data, error: null, status: 200 }) as never;

beforeEach(() => jest.clearAllMocks());

describe('reading', () => {
  it('turns filters, order and paging into parameters and leaves out empty filters', async () => {
    await unifiedDB.query('songs', {
      select: 'id',
      filter: { level: 'beginner', key: null, author: undefined },
      order: 'title.asc',
      limit: 10,
      offset: 20,
    });

    expect(router.get).toHaveBeenCalledWith('/songs', {
      select: 'id',
      level: 'eq.beginner',
      order: 'title.asc',
      limit: '10',
      offset: '20',
    });
  });

  it.each([
    ['the row', [{ id: 'song-1' }], { id: 'song-1' }],
    ['nothing for an unknown id', [], null],
    ['nothing when the answer is empty', null, null],
  ])('findById gives %s', async (_what, rows, found) => {
    router.get.mockResolvedValue(answer(rows));

    await expect(db.songs.findById('song-1')).resolves.toMatchObject({ data: found });
    expect(router.get).toHaveBeenCalledWith('/songs', { select: '*', id: 'eq.song-1', limit: '1' });
  });

  it.each([
    [[{ count: '12' }], 12],
    [[], 0],
    [null, 0],
  ])('count reads %j as %d', async (rows, total) => {
    router.get.mockResolvedValue(answer(rows));

    await expect(db.lessons.count({ status: 'SCHEDULED', title: null })).resolves.toMatchObject({
      data: total,
    });
    expect(router.get).toHaveBeenCalledWith('/lessons', {
      select: 'count',
      status: 'eq.SCHEDULED',
    });
  });
});

describe.each(['songs', 'lessons', 'profiles'] as const)('db.%s', (table) => {
  it('sends every operation to its own table', async () => {
    router.get.mockResolvedValue(answer([]));
    const row = { title: 'x' } as never;

    await db[table].findAll();
    await db[table].findById('id-1');
    await db[table].count();
    await db[table].create(row);
    await db[table].update('id-1', row);
    await db[table].delete('id-1');

    expect(router.get.mock.calls.map(([path]) => path)).toEqual(Array(3).fill(`/${table}`));
    expect(router.post).toHaveBeenCalledWith(`/${table}`, row);
    expect(router.patch).toHaveBeenCalledWith(`/${table}`, row, { id: 'eq.id-1' });
    expect(router.delete).toHaveBeenCalledWith(`/${table}`, { id: 'eq.id-1' });
  });
});

describe('functions', () => {
  it.each([
    ['is_admin', () => db.rpc.isAdmin(), {}],
    ['is_teacher', () => db.rpc.isTeacher(), {}],
    ['is_student', () => db.rpc.isStudent(), {}],
    ['has_role', () => db.rpc.hasRole('admin'), { _role: 'admin' }],
    [
      'soft_delete_song_with_cascade',
      () => db.rpc.softDeleteSong('song-1', 'user-1'),
      { song_uuid: 'song-1', user_uuid: 'user-1' },
    ],
    ['sql', () => unifiedDB.raw('select 1'), { query: 'select 1', params: [] }],
  ])('calls %s', async (name, call, args) => {
    await call();

    expect(router.post).toHaveBeenCalledWith(`/rpc/${name}`, args);
  });

  it('passes on the connection info and its refresh', () => {
    expect(unifiedDB.getDatabaseInfo()).toEqual({ isLocal: true });
    unifiedDB.refreshConnection();
    expect(router.refreshEndpoint).toHaveBeenCalledTimes(1);
  });
});

import {
  createSongHandler,
  deleteSongHandler,
  getSongsHandler,
  updateSongHandler,
} from './handlers';

/**
 * What the handlers do for a caller, and what they answer when the database fails, is proven on
 * the real database in route.rls.test.ts and route.apikey.rls.test.ts. Left here: the one thing
 * the route never lets through, a call without a user (the songs list calls the handler itself).
 */
const admin = { isAdmin: true, isTeacher: false };
const song = { title: 'New Song', author: 'Artist', level: 'beginner', key: 'C' };

/** A client that must not be used. */
const untouched = new Proxy(
  {},
  {
    get: (_client, name) => {
      throw new Error(`the database was asked: ${String(name)}`);
    },
  }
) as never;

it.each([
  ['getSongsHandler', () => getSongsHandler(untouched, null, admin, {})],
  ['createSongHandler', () => createSongHandler(untouched, null, admin, song)],
  ['updateSongHandler', () => updateSongHandler(untouched, null, admin, 'song-1', song)],
  ['deleteSongHandler', () => deleteSongHandler(untouched, null, admin, 'song-1')],
])('%s answers 401 without a user and asks the database nothing', async (_name, call) => {
  expect(await call()).toEqual({ error: 'Unauthorized', status: 401 });
});

/** RPC argument names have to match the database function's parameters. */
jest.mock('./database-router', () => ({ dbRouter: { post: jest.fn() } }));

import { dbRouter } from './database-router';
import { db } from './unified-db';

describe('db.rpc.hasActiveLessonAssignments', () => {
  it('passes the song id as p_song_id', async () => {
    await db.rpc.hasActiveLessonAssignments('song-1');

    expect(dbRouter.post).toHaveBeenCalledWith('/rpc/has_active_lesson_assignments', {
      p_song_id: 'song-1',
    });
  });
});

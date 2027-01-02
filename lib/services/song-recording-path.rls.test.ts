/**
 * The recording path read under real sessions: whose recordings pass a step, and what a deleted song or a failed read
 * does to it. The steps are this run's own songs; what passes a step is unit-tested in lib/songs/recording-path.
 */
import RecordingPathPage from '@/app/dashboard/admin/recording-path/page';
import type { RecordingPathLevel } from '@/lib/songs/recording-path/recording-path.types';
import {
  actAs,
  describeIfRls,
  rlsRunId,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';

import { getRecordingPath } from './song-recording-path';

const AUTHOR = 'RLS Path Author';
const EXERCISE_KEY = `rls-path-${rlsRunId().toLowerCase()}`;
const SONGS = ['path-first', 'path-second', 'path-exercise', 'path-off'] as const;

const LEVEL: RecordingPathLevel = {
  id: 'beginner',
  stages: [
    {
      title: 'Stage',
      steps: [
        { type: 'song', title: rlsSongTitle('path-first'), author: AUTHOR },
        { type: 'song', title: rlsSongTitle('path-second'), author: AUTHOR },
        { type: 'exercise', title: 'An exercise', exerciseKey: EXERCISE_KEY },
      ],
    },
  ],
};

describeIfRls('the recording path on the real database', () => {
  let fx: TwoTeacherFixture;
  const id = {} as Record<(typeof SONGS)[number], string>;

  const record = (song: (typeof SONGS)[number], by: { id: string }, video: string) =>
    seedRow(fx.service, 'song_recordings', {
      song_id: id[song],
      kind: 'full',
      url: `https://www.youtube.com/watch?v=${video}`,
      created_by: by.id,
    });
  const pathOf = async (teacher: TwoTeacherFixture['teacherA']) => {
    await actAs(teacher);
    return getRecordingPath(teacher.id, LEVEL);
  };
  const statesOf = async (teacher: TwoTeacherFixture['teacherA']) =>
    (await pathOf(teacher)).stages[0].steps.map(({ state }) => state);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const who of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', who.id, { is_development: false });
    }
    // The page is for an admin, and only an admin's session is given the deleted songs as well.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_admin: true });
    for (const song of SONGS) {
      id[song] = await fx.seedSong(song);
      await updateRow(fx.service, 'songs', id[song], { author: AUTHOR });
    }
    await updateRow(fx.service, 'songs', id['path-exercise'], { exercise_key: EXERCISE_KEY });
  }, 90_000);

  beforeEach(async () => {
    await fx.service.from('song_recordings').delete().in('song_id', Object.values(id));
  });

  afterAll(async () => {
    await fx?.cleanup(); // the songs, and with them their recordings
  }, 60_000);

  it('passes a step for whoever recorded it, not for another teacher', async () => {
    await record('path-first', fx.teacherA, 'aaaaaaaaaaa');
    await record('path-second', fx.teacherB, 'bbbbbbbbbbb');

    expect(await statesOf(fx.teacherA)).toEqual(['recorded', 'ready', 'ready']);
    expect(await statesOf(fx.teacherB)).toEqual(['ready', 'recorded', 'ready']);
  });

  it('carries the link, the date and the song of a recording', async () => {
    await record('path-exercise', fx.teacherA, 'ccccccccccc');
    await record('path-off', fx.teacherA, 'ddddddddddd');
    const path = await pathOf(fx.teacherA);

    expect(path.stages[0].steps[2]).toMatchObject({
      state: 'recorded',
      songId: id['path-exercise'],
      recordings: [
        {
          songId: id['path-exercise'],
          kind: 'full',
          url: 'https://www.youtube.com/watch?v=ccccccccccc',
          createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        },
      ],
    });
    expect(path.offPath).toEqual([
      expect.objectContaining({ title: rlsSongTitle('path-off'), author: AUTHOR }),
    ]);
  });

  it('a deleted song leaves the path and takes its recordings out of view', async () => {
    await record('path-first', fx.teacherA, 'aaaaaaaaaaa');
    await updateRow(fx.service, 'songs', id['path-first'], {
      deleted_at: new Date().toISOString(),
    });
    try {
      const path = await pathOf(fx.teacherA);
      expect(path.stages[0].steps[0].state).toBe('not_in_catalogue');
      expect(path).toMatchObject({ done: 0, offPath: [] });
    } finally {
      await updateRow(fx.service, 'songs', id['path-first'], { deleted_at: null });
    }
  });

  it('sends a new recording to the oldest copy of a song', async () => {
    const copy = await fx.seedSong('path-second');
    // The ids are random. The older copy is the one that comes last by id, so the id cannot decide.
    const [newer, older] = [id['path-second'], copy].sort();
    try {
      await updateRow(fx.service, 'songs', copy, { author: AUTHOR });
      await updateRow(fx.service, 'songs', newer, { created_at: '2026-02-01T00:00:00Z' });
      await updateRow(fx.service, 'songs', older, { created_at: '2026-01-01T00:00:00Z' });
      expect((await pathOf(fx.teacherA)).stages[0].steps[1]).toMatchObject({
        state: 'ready',
        songId: older,
      });
    } finally {
      await fx.service.from('songs').delete().eq('id', copy);
    }
  });

  it('the page asks for the recordings of the profile, not of the sign-in account', async () => {
    expect(fx.teacherA.id).not.toBe(fx.teacherA.userId);
    await record('path-off', fx.teacherA, 'eeeeeeeeeee');
    await actAs(fx.teacherA);
    const page = await RecordingPathPage();
    expect(page.props.children.props.path.offPath).toEqual([
      expect.objectContaining({ title: rlsSongTitle('path-off') }),
    ]);
  });

  it.each(['songs', 'song_recordings'])(
    'a failed read of %s is an error, not an empty path',
    async (table) => {
      await expect(withFailingRequest({ table }, () => pathOf(fx.teacherA))).rejects.toThrow(
        'recording path'
      );
    }
  );
});

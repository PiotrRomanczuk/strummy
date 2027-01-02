/**
 * The admin's repertoire statistics on the real database: a song joined with
 * its analysis, its transcription and the students of every teacher who play
 * it. Paging and failed reads: repertoire-stats-queries.test.ts. Who may ask:
 * app/api/admin/repertoire-stats/csv/route.rls.test.ts.
 *
 * @see lib/services/repertoire-stats-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { songRow, TRACK_STATS } from '@/lib/repertoire-stats/repertoire-song.fixture';

import { getRepertoireSongDetail, getRepertoireSongs } from './repertoire-stats-queries';

describeIfRls('repertoire statistics — songs joined with their recording and students', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'repertoire-stats');
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    if (admin) {
      const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('gives an admin the live songs by title, with what each one has', async () => {
    // The query reads by id: the later id gets the earlier title, so the order comes from the title.
    const [bare, full] = [await fx.seedSong('stats'), await fx.seedSong('stats')].sort();
    await updateRow(fx.service, 'songs', bare, { title: rlsSongTitle('stats-b') });
    await updateRow(fx.service, 'songs', full, { title: rlsSongTitle('stats-a') });
    const deleted = await fx.seedSong('stats-c');
    await updateRow(fx.service, 'songs', deleted, { deleted_at: '2026-01-01T00:00:00Z' });
    const { id: _id, title: _title, ...entered } = songRow({ capo_fret: 1 });
    await updateRow(fx.service, 'songs', full, entered);
    await seedRow(fx.service, 'song_analyses', {
      song_id: full,
      tool: 'rls',
      bpm: 87.25,
      beats_per_bar: 3,
      key: 'F#m',
      source_duration_ms: 259_000,
      duration_matches: true,
      chords: ['F#m', 'A'],
      analysis: {
        key: { strength: 0.9 },
        harmony: {
          capo: { fret: 2 },
          progressions: [{ roman: ['i', 'bIII'], chords: ['F#m', 'A'], bars: 16 }],
        },
      },
    });
    await seedRow(fx.service, 'song_transcriptions', {
      song_id: full,
      recording_url: 'https://youtu.be/x',
      tool_version: 'rls',
      note_count: 700,
      grid: {},
      tracks: {},
      stats: { Bas: TRACK_STATS.Bas },
    });
    for (const student of [fx.studentA1, fx.studentB1]) {
      await seedRow(fx.service, 'student_repertoire', { song_id: full, student_id: student.id });
    }

    await actAs(admin);
    const songs = await withOnlyRows('songs', [bare, full, deleted], getRepertoireSongs);

    expect(songs).toEqual([
      {
        id: full,
        title: rlsSongTitle('stats-a'),
        author: 'Oasis',
        category: 'Rock',
        level: 'beginner',
        hasLink: true,
        students: 2,
        entered: {
          tempo: 87,
          key: 'F#m',
          capo: 1,
          durationMs: 258_000,
          chords: 'F#m, A, E, B',
        },
        measured: {
          bpm: 87.25,
          beatsPerBar: 3,
          key: 'F#m',
          keyStrength: 0.9,
          durationMs: 259_000,
          durationMatches: true,
          chords: ['F#m', 'A'],
          suggestedCapo: 2,
          progressions: [{ roman: ['i', 'III'], chords: ['F#m', 'A'], bars: 16 }],
        },
        transcription: {
          notes: 700,
          tracks: { Bas: { notes: 400, low: 30, high: 52, perBar: 3.1, activeShare: 0.9 } },
        },
      },
      {
        id: bare,
        title: rlsSongTitle('stats-b'),
        author: null,
        category: null,
        level: null,
        hasLink: false,
        students: 0,
        entered: { tempo: null, key: null, capo: 0, durationMs: null, chords: null },
        measured: null,
        transcription: null,
      },
    ]);
  });

  describe('one song for the progressions view', () => {
    it('gives its chord sheet, and the sections of its recording with their chords', async () => {
      const song = await fx.seedSong('detail');
      const sheet = '[F#m]Today is [A]gonna be';
      await updateRow(fx.service, 'songs', song, { lyrics_with_chords: sheet });
      await seedRow(fx.service, 'song_analyses', {
        song_id: song,
        tool: 'rls',
        key: 'F#m',
        chords: ['F#m', 'A'],
        analysis: {
          sections: [{ label: 'Verse', bars: 2, start_s: 4.5, first_bar: 1 }],
          chords: [
            { bar: 1, chord: 'F#m' },
            { bar: 2, chord: 'A' },
          ],
          harmony: {
            vocabulary: [
              { chord: 'F#m', roman: 'i' },
              { chord: 'A', roman: 'bIII' },
            ],
          },
        },
      });

      await actAs(admin);
      expect(await getRepertoireSongDetail(song)).toEqual({
        sheet,
        // In a minor key the third chord is written without the flat.
        sections: [
          { label: 'Verse', bars: 2, startS: 4.5, chords: ['F#m', 'A'], roman: ['i', 'III'] },
        ],
      });
    });

    it('a song without a sheet and a recording has neither; a failed read gives nothing', async () => {
      const song = await fx.seedSong('detail-bare');
      await actAs(admin);
      expect(await getRepertoireSongDetail(song)).toEqual({ sheet: null, sections: [] });
      for (const table of ['songs', 'song_analyses']) {
        expect(await withFailingRequest({ table }, () => getRepertoireSongDetail(song))).toBeNull();
      }
    });
  });
});

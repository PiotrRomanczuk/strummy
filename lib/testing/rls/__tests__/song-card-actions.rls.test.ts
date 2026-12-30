/**
 * The song card as the app itself serves it (#1167, #1173, #1174): the real page loaders and the real
 * `saveSongCardReview` action run as signed-in teacher / student through `actAs`, against the dev stack.
 *
 * The RPC and the table policies are covered in song-card-for-student / song-card-reviews; this suite proves the
 * app code on top of them: a teacher's card and review round-trip, a student gets only the cut-down card of a
 * repertoire song and cannot save a review, and an anonymous visitor gets nothing.
 */

import { saveSongCardReview } from '@/app/dashboard/songs/[id]/card/actions';
import { getSongCard } from '@/lib/services/song-card-queries';
import { getSongCardReview } from '@/lib/services/song-card-review';
import { getSongCardForStudent } from '@/lib/services/song-card-student';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '../index';

const VIDEO = 'Y7C21yNsw2g';
const URL = `https://www.youtube.com/watch?v=${VIDEO}`;
const DOWNBEATS = [0.5, 2.5, 4.5, 6.5];
const ANALYSIS = {
  tool: 'rls',
  source_url: URL,
  analysis: {
    duration_s: 9,
    grid: { bpm: 120, beats_per_bar: 4, beats_s: DOWNBEATS, downbeats_s: DOWNBEATS },
    key: { tonic: 'G', scale: 'major' },
    chords: [
      { bar: 1, chord: 'G' },
      { bar: 2, chord: 'Em' },
    ],
    rhythm: [{ track: 'Gitara', pattern: 'X.X.X.X.X.X.X.X.' }],
  },
};
const approve = (group: string, isApproved: boolean) => ({ kind: 'approve', group, isApproved });

describeIfRls('song card — app loaders and review action by role', () => {
  let fx: TwoTeacherFixture;
  let inRepertoire: string;
  let elsewhere: string;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    inRepertoire = await fx.seedSong('card-actions-own');
    elsewhere = await fx.seedSong('card-actions-other');
    for (const songId of [inRepertoire, elsewhere]) {
      const { error } = await fx.service
        .from('song_analyses')
        .insert({ song_id: songId, ...ANALYSIS });
      if (error) throw new Error(`insert song_analyses failed: ${error.message}`);
    }
    const rep = await fx.service
      .from('student_repertoire')
      .insert({ student_id: fx.studentA1.id, song_id: inRepertoire });
    if (rep.error) throw new Error(`insert repertoire failed: ${rep.error.message}`);
  }, 30_000);

  afterAll(async () => {
    // songs -> analyses, reviews and the repertoire row cascade.
    await fx?.cleanup();
  });

  it('a teacher gets the card of any analysed song', async () => {
    await actAs(fx.teacherA);
    for (const songId of [inRepertoire, elsewhere]) {
      const card = await getSongCard(songId);
      expect(card?.youtubeId).toBe(VIDEO);
    }
  });

  it('a student gets the card of a repertoire song only, and nothing through the staff loader', async () => {
    await actAs(fx.studentA1);
    const own = await getSongCardForStudent(inRepertoire);
    expect(own?.card.youtubeId).toBe(VIDEO);
    expect(own?.review.approvedGroups).toEqual([]);
    expect(await getSongCardForStudent(elsewhere)).toBeNull();
    expect(await getSongCard(inRepertoire)).toBeNull();
  });

  it('a student cannot save a review: forbidden, nothing stored', async () => {
    await actAs(fx.studentA1);
    expect(await saveSongCardReview(inRepertoire, VIDEO, approve('verse', true))).toEqual({
      error: 'forbidden',
    });
    const rows = await fx.service
      .from('song_card_reviews')
      .select('song_id')
      .eq('song_id', inRepertoire);
    expect(rows.data).toEqual([]);
  });

  it('an anonymous visitor cannot save a review', async () => {
    actAsAnonymous();
    expect(await saveSongCardReview(inRepertoire, VIDEO, approve('verse', true))).toEqual({
      error: 'forbidden',
    });
  });

  it('rejects malformed input before touching the database', async () => {
    await actAs(fx.teacherA);
    expect(
      await saveSongCardReview(inRepertoire, VIDEO, { kind: 'strum', group: 'verse', code: 'xx' })
    ).toEqual({ error: 'invalid' });
    expect(await saveSongCardReview(inRepertoire, 'bad video!!', approve('verse', true))).toEqual({
      error: 'invalid',
    });
    expect(await saveSongCardReview('not-a-uuid', VIDEO, approve('verse', true))).toEqual({
      error: 'invalid',
    });
  });

  it('a teacher approves, corrects a chord and sets a strum; another teacher only reads it', async () => {
    await actAs(fx.teacherA);
    expect(await saveSongCardReview(inRepertoire, VIDEO, approve('verse', true))).toMatchObject({
      review: { approvedGroups: ['verse'] },
    });
    await saveSongCardReview(inRepertoire, VIDEO, { kind: 'chord', bar: 2, chord: 'Am' });
    const final = await saveSongCardReview(inRepertoire, VIDEO, {
      kind: 'strum',
      group: 'verse',
      code: 'd.du.udud.du.udu',
    });
    expect(final).toMatchObject({
      review: {
        approvedGroups: ['verse'],
        chordEdits: { 2: 'Am' },
        strums: { verse: 'd.du.udud.du.udu' },
      },
    });

    await actAs(fx.teacherB);
    const read = await getSongCardReview(inRepertoire, VIDEO);
    expect(read.approvedGroups).toEqual(['verse']);
    expect(read.chordEdits).toEqual({ 2: 'Am' });

    expect(await saveSongCardReview(inRepertoire, VIDEO, approve('verse', false))).toEqual({
      error: 'failed',
    });
    expect((await getSongCardReview(inRepertoire, VIDEO)).approvedGroups).toEqual(['verse']);
  });

  it('a student sees the teacher review of a repertoire card; a review of another recording is ignored', async () => {
    await actAs(fx.teacherA);
    await saveSongCardReview(inRepertoire, VIDEO, approve('chorus', true));
    await actAs(fx.studentA1);
    const own = await getSongCardForStudent(inRepertoire);
    expect(own?.review.approvedGroups).toEqual(['verse', 'chorus']);

    await actAs(fx.teacherA);
    expect((await getSongCardReview(inRepertoire, 'AAAAAAAAAAA')).approvedGroups).toEqual([]);
  });
});

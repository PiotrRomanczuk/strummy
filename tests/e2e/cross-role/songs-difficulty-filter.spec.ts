import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';

/**
 * #1285: the songs list can be narrowed by difficulty measured from the recording. Teacher and student open the
 * same list through the same URL: the song with barre chords drops out of "no barre", a song without an analysis
 * is never offered, and the student gets the answer without reading the analysis itself.
 */

const STAMP = Date.now();
const titles = {
  easy: `E2E difficulty easy ${STAMP}`,
  barre: `E2E difficulty barre ${STAMP}`,
  bare: `E2E difficulty bare ${STAMP}`,
};
const metrics = (barreShare: number) => ({
  bpm: 100,
  chords: 4,
  barre_share: barreShare,
  chord_changes_per_bar: 0.5,
  strum_off_beat: 0.4,
  strum_sixteenths: 0.1,
});

test.describe('Songs list difficulty filter', { tag: ['@cross-role', '@access-control'] }, () => {
  let db: ReturnType<typeof adminClient>;
  const ids: string[] = [];

  test.beforeAll(async () => {
    db = adminClient();
    for (const [kind, title] of Object.entries(titles)) {
      const { data, error } = await db
        .from('songs')
        .insert({ title, author: 'E2E', level: 'beginner' })
        .select('id')
        .single();
      if (error || !data) throw new Error(`could not seed song: ${error?.message}`);
      ids.push(data.id);
      if (kind === 'bare') continue;
      const analysis = await db.from('song_analyses').insert({
        song_id: data.id,
        tool: 'e2e',
        source_url: 'https://www.youtube.com/watch?v=Y7C21yNsw2g',
        analysis: { metrics: metrics(kind === 'barre' ? 0.9 : 0) },
      });
      if (analysis.error) throw new Error(`could not seed analysis: ${analysis.error.message}`);
    }
  });

  test.afterAll(async () => {
    // songs -> song_analyses cascade.
    await db.from('songs').delete().in('id', ids);
  });

  for (const role of ['teacher', 'student'] as const) {
    test(`${role}: "no barre" keeps the song without barre chords only`, async ({
      page,
      loginAs,
    }) => {
      await loginAs(role);
      await page.goto(`/dashboard/songs?search=${STAMP}`);
      for (const title of Object.values(titles)) {
        await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
      }

      await page.goto(`/dashboard/songs?search=${STAMP}&difficulty=no_barre`);
      await expect(page.getByText(titles.easy).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(titles.barre).filter({ visible: true })).toHaveCount(0);
      await expect(page.getByText(titles.bare).filter({ visible: true })).toHaveCount(0);
    });
  }
});

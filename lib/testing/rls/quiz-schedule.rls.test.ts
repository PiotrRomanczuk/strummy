/**
 * The chord quiz's review schedule (`chord_srs`), saved and read by the app's own
 * server actions as a signed-in student, on the real database.
 *
 * Saving a round answers "saved" even when its schedule was refused (that part is
 * only logged), so what is checked here is the stored rows, not the answer.
 * Who may read or write the table directly is in __tests__/quiz-skills.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import { getChordsDueCount, getDueChordIds } from '@/app/actions/chord-srs';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import {
  actAs,
  actAsAnonymous,
  createServiceClient,
  createSignedInRlsUser,
  describeIfRls,
  rlsRunId,
  seedTwoTeachers,
  type SeededUser,
} from './index';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
type Service = ReturnType<typeof createServiceClient>;
type Card = {
  chord_id: string;
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_review_at: string;
};

const answer = (chordId: string, isRight = true) => ({
  chord_id: chordId,
  selected_answer: 'C',
  is_correct: isRight,
  response_time_ms: 900,
});

describeIfRls('chord quiz review schedule — the real actions', () => {
  let service: Service;
  const users: SeededUser[] = [];

  /** A real account: the actions refuse development accounts by design. */
  const student = async (label: string, isDemo = false): Promise<SeededUser> => {
    const tag = `quiz-${label}-${rlsRunId()}`;
    const user = await createSignedInRlsUser(service, 'student', tag, { is_development: isDemo });
    users.push(user);
    return user;
  };
  const cardsOf = async (user: SeededUser): Promise<Record<string, Card>> => {
    const { data, error } = await service
      .from('chord_srs')
      .select('chord_id, repetitions, interval_days, ease_factor, next_review_at')
      .eq('student_id', user.id);
    if (error) throw new Error(error.message);
    return Object.fromEntries((data as Card[]).map((card) => [card.chord_id, card]));
  };
  const seedCards = async (user: SeededUser, cards: Array<Partial<Card>>) => {
    const { error } = await service
      .from('chord_srs')
      .insert(cards.map((card) => ({ student_id: user.id, ...card })));
    if (error) throw new Error(`seed chord_srs failed: ${error.message}`);
  };
  const inDays = (card: Card) => (Date.parse(card.next_review_at) - Date.now()) / DAY;

  beforeAll(() => {
    service = createServiceClient();
  });

  afterAll(async () => {
    // Attempts and schedule rows cascade from the profile.
    for (const user of users) {
      const { error } = await service.auth.admin.deleteUser(user.userId);
      if (error) throw new Error(`cleanup of ${user.email} failed: ${error.message}`);
    }
  }, 60_000);

  it('a first round schedules every chord for tomorrow, a missed one with less ease', async () => {
    const user = await student('first');
    await actAs(user);
    const ids = CHORD_VOICINGS.slice(0, 10).map((voicing) => voicing.id);

    const result = await submitChordQuizSession(ids.map((id, i) => answer(id, i > 0)));

    expect(result).toEqual({ success: true, inserted: 10 });
    const cards = await cardsOf(user);
    expect(Object.keys(cards).sort()).toEqual([...ids].sort());
    for (const card of Object.values(cards)) {
      expect(card.interval_days).toBe(1);
      expect(inDays(card)).toBeGreaterThan(0.9);
      expect(inDays(card)).toBeLessThan(1.1);
    }
    expect(cards[ids[0]]).toMatchObject({ repetitions: 0, ease_factor: 2.3 });
    expect(cards[ids[1]]).toMatchObject({ repetitions: 1, ease_factor: 2.5 });
    expect(await getDueChordIds()).toEqual({ chordIds: [] });
  });

  it('a chord known 16 times in a row does not lose the schedule of the whole round', async () => {
    const user = await student('long-run');
    await seedCards(user, [
      { chord_id: 'Am-open', repetitions: 16, interval_days: 2_270_520, ease_factor: 2.5 },
      { chord_id: 'Em-open', repetitions: 20, interval_days: 88_692_188, ease_factor: 2.5 },
    ]);
    await actAs(user);

    const round = ['E-open', 'Am-open', 'Em-open', 'D-open'].map((id) => answer(id));
    expect(await submitChordQuizSession(round)).toEqual({ success: true, inserted: 4 });

    const cards = await cardsOf(user);
    expect(cards['Am-open']).toMatchObject({ repetitions: 17, interval_days: 36_500 });
    expect(cards['Em-open']).toMatchObject({ repetitions: 21, interval_days: 36_500 });
    expect(cards['E-open']).toMatchObject({ repetitions: 1 });
    expect(cards['D-open']).toMatchObject({ repetitions: 1 });
  });

  it('a chord asked twice counts both answers, in order', async () => {
    const user = await student('twice');
    await actAs(user);

    await submitChordQuizSession([
      answer('C-open'),
      answer('G-open', false),
      answer('C-open'),
      answer('G-open'),
    ]);

    const cards = await cardsOf(user);
    expect(cards['C-open']).toMatchObject({ repetitions: 2, interval_days: 6, ease_factor: 2.5 });
    expect(cards['G-open']).toMatchObject({ repetitions: 1, interval_days: 1, ease_factor: 2.3 });
  });

  it('lists only my chords that are due, the longest waiting first, at most 30', async () => {
    const [user, other] = [await student('due'), await student('due-other')];
    const at = (offset: number) => new Date(Date.now() + offset).toISOString();
    const waiting = CHORD_VOICINGS.slice(0, 35).map((voicing, i) => ({
      chord_id: voicing.id,
      next_review_at: at(-(i + 1) * MINUTE),
    }));
    await seedCards(user, [...waiting, { chord_id: 'later', next_review_at: at(10 * MINUTE) }]);
    await seedCards(other, [{ chord_id: 'not-mine', next_review_at: at(-DAY) }]);
    await actAs(user);

    const longestFirst = waiting.map((card) => card.chord_id).reverse();
    expect(await getDueChordIds()).toEqual({ chordIds: longestFirst.slice(0, 30) });
    expect(await getChordsDueCount()).toEqual({ count: 35 });
  });

  it("a teacher who plays is not asked their students' due chords", async () => {
    const fx = await seedTwoTeachers();
    try {
      await seedCards(fx.studentA1, [{ chord_id: 'C-open', next_review_at: '2026-01-01T00:00Z' }]);
      const { data } = await fx.teacherA.client.from('chord_srs').select('chord_id');
      expect(data).toEqual([{ chord_id: 'C-open' }]); // the teacher may read the row

      await actAs(fx.teacherA);
      expect(await getDueChordIds()).toEqual({ chordIds: [] });
      expect(await getChordsDueCount()).toEqual({ count: 0 });
    } finally {
      await fx.cleanup();
    }
  }, 90_000);

  it('saves nothing for a demo account and nothing without a session', async () => {
    const demo = await student('demo', true);
    await actAs(demo);
    expect(await submitChordQuizSession([answer('C-open')])).toEqual({ error: 'demo_account' });
    expect(await cardsOf(demo)).toEqual({});

    actAsAnonymous();
    const refused = { error: 'Unauthorized' };
    expect(await submitChordQuizSession([answer('C-open')])).toEqual({ error: 'signed_out' });
    expect(await getDueChordIds()).toEqual(refused);
    expect(await getChordsDueCount()).toEqual(refused);
  });
});

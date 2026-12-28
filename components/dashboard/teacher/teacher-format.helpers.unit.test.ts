import {
  formatClock,
  formatHourLabel,
  greetingKeyFor,
  isCancelledStatus,
  levelLabel,
  narrowWeekday,
  nextLessonIndex,
  summariseActiveLessons,
} from './teacher-format.helpers';
import { attentionReasonText, buildAttentionFlags } from './teacher-attention.helpers';

// Local-time ISO so the assertions hold in any CI timezone.
const at = (h: number, m = 0) => new Date(2026, 9, 13, h, m).toISOString();

describe('formatClock', () => {
  it('keeps the compact English "4:00p"', () => {
    expect(formatClock(at(16), 'en')).toBe('4:00p');
  });

  it('uses a 24-hour clock for Polish — "4:00p" means nothing there', () => {
    expect(formatClock(at(16), 'pl')).toBe('16:00');
    expect(formatClock(at(9, 5), 'pl')).toBe('09:05');
  });
});

describe('formatHourLabel', () => {
  it('reads 9a / 12p / 1p in English and 9:00 / 13:00 in Polish', () => {
    expect([9, 12, 13].map((h) => formatHourLabel(h, 'en'))).toEqual(['9a', '12p', '1p']);
    expect([9, 13].map((h) => formatHourLabel(h, 'pl'))).toEqual(['9:00', '13:00']);
  });
});

describe('narrowWeekday', () => {
  it('gives the Polish initial for a date (Tuesday → W, Wednesday → Ś)', () => {
    expect(narrowWeekday('2026-10-13', 'pl')).toBe('W');
    expect(narrowWeekday('2026-10-14', 'pl')).toBe('Ś');
    expect(narrowWeekday('2026-10-12', 'en')).toBe('M');
  });
});

describe('greetingKeyFor', () => {
  it.each([
    [3, 'greetingStillHere'],
    [9, 'greetingMorning'],
    [14, 'greetingAfternoon'],
    [19, 'greetingEvening'],
    [23, 'greetingLateNight'],
  ])('%ih → %s', (hour, key) => {
    expect(greetingKeyFor(new Date(2026, 9, 13, hour))).toBe(key);
  });
});

describe('levelLabel', () => {
  const t = (key: string) => `[${key}]`;
  it('translates known levels case-insensitively and passes unknown ones through', () => {
    expect(levelLabel(t, 'Beginner')).toBe('[level.beginner]');
    expect(levelLabel(t, 'virtuoso')).toBe('virtuoso');
  });
});

describe('attention flags', () => {
  const now = new Date(2026, 9, 13, 12);
  const t = (key: string, v?: Record<string, number>) => `${key}:${JSON.stringify(v ?? {})}`;

  it('returns reasons as data and renders them through the translator', () => {
    const flags = buildAttentionFlags(
      [
        {
          studentId: 's1',
          name: 'A',
          email: 'a@x',
          lastPracticedAt: null,
          daysSincePractice: null,
        },
        { studentId: 's2', name: 'B', email: 'b@x', lastPracticedAt: null, daysSincePractice: 9 },
      ],
      [
        {
          id: 'as1',
          title: 'Worksheet',
          studentName: 'C',
          studentEmail: 'c@x',
          dueDate: new Date(2026, 9, 11, 12).toISOString(),
        },
      ],
      now
    );
    expect(flags.map((f) => f.reason)).toEqual([
      { kind: 'noPracticeYet' },
      { kind: 'noPracticeDays', days: 9 },
      { kind: 'overdue', days: 2 },
    ]);
    expect(flags.map((f) => attentionReasonText(t, f.reason))).toEqual([
      'reasonNoPracticeYet:{}',
      'reasonNoPracticeDays:{"days":9}',
      'reasonOverdue:{"days":2}',
    ]);
  });

  it('puts practice gaps before overdue homework and stops at the limit', () => {
    const gap = (n: number) => ({
      studentId: `s${n}`,
      name: `Student ${n}`,
      email: null,
      lastPracticedAt: null,
      daysSincePractice: 20 - n,
    });
    const homework = {
      id: 'as1',
      title: 'Worksheet',
      studentName: 'C',
      studentEmail: null,
      dueDate: null,
    };
    const keys = (gaps: number, limit?: number) =>
      buildAttentionFlags(
        Array.from({ length: gaps }, (_, n) => gap(n)),
        [homework],
        now,
        limit
      ).map((f) => f.key);
    expect(keys(2)).toEqual(['p-s0', 'p-s1', 'a-as1']);
    expect(keys(6)).toEqual(['p-s0', 'p-s1', 'p-s2', 'p-s3', 'p-s4']);
    expect(keys(6, 3)).toEqual(['p-s0', 'p-s1', 'p-s2']);
  });
});

describe('cancelled lessons', () => {
  const mk = (status: string, at: string, durationMinutes: number | null = 45) => ({
    status,
    scheduledAt: at,
    durationMinutes,
  });

  it('recognises CANCELLED in any casing and the US spelling', () => {
    expect(isCancelledStatus('CANCELLED')).toBe(true);
    expect(isCancelledStatus('cancelled')).toBe(true);
    expect(isCancelledStatus('Canceled')).toBe(true);
    expect(isCancelledStatus('SCHEDULED')).toBe(false);
  });

  it('leaves cancelled lessons out of the day totals', () => {
    const lessons = [
      mk('CANCELLED', '2026-07-20T10:00:00'),
      mk('SCHEDULED', '2026-07-20T11:00:00', 60),
      mk('COMPLETED', '2026-07-20T12:00:00', null),
    ];
    expect(summariseActiveLessons(lessons)).toEqual({ count: 2, totalMinutes: 105 });
  });

  it('picks the nearest upcoming lesson that is not cancelled', () => {
    const now = new Date(2026, 6, 20, 14, 0, 0);
    const lessons = [
      mk('COMPLETED', new Date(2026, 6, 20, 9, 0).toISOString()),
      mk('CANCELLED', new Date(2026, 6, 20, 15, 0).toISOString()),
      mk('SCHEDULED', new Date(2026, 6, 20, 16, 0).toISOString()),
    ];
    expect(nextLessonIndex(lessons, now)).toBe(2);
    expect(nextLessonIndex(lessons.slice(0, 2), now)).toBe(-1);
  });

  it('skips a later lesson already marked completed (#3749)', () => {
    const now = new Date(2026, 6, 20, 14, 0, 0);
    const lessons = [
      mk('COMPLETED', new Date(2026, 6, 20, 20, 0).toISOString()),
      mk('SCHEDULED', new Date(2026, 6, 20, 21, 0).toISOString()),
    ];
    expect(nextLessonIndex(lessons, now)).toBe(1);
  });
});

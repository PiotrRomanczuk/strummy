import { buildBrief, practiceWindowStart, songIds, type BriefRows } from './lesson-brief-build';

const AT = '2026-12-09T17:00:00.000Z';
const LESSON = {
  id: 'lesson-1',
  scheduled_at: '2026-12-02T17:00:00.000Z',
  title: 'Barre F',
  notes: 'Refren wolniej',
  summary: null,
};
const SONGS = new Map([
  ['s1', { id: 's1', title: 'Wonderwall', author: 'Oasis' }],
  ['s2', { id: 's2', title: 'Hey There Delilah', author: "Plain White T's" }],
]);

function rows(overrides: Partial<BriefRows> = {}): BriefRows {
  return {
    student: { id: 'student-1', name: 'Jan' },
    at: AT,
    practiceSince: LESSON.scheduled_at,
    lesson: LESSON,
    lessonSongs: [],
    assignments: [],
    practice: [],
    progress: [],
    privateNotes: null,
    songs: SONGS,
    ...overrides,
  };
}

describe('practiceWindowStart', () => {
  it('starts at the previous lesson', () => {
    expect(practiceWindowStart(AT, LESSON)).toBe(LESSON.scheduled_at);
  });

  it('falls back to 14 days before the lesson when there is none', () => {
    expect(practiceWindowStart(AT, null)).toBe('2026-11-25T17:00:00.000Z');
  });
});

describe('songIds', () => {
  it('collects ids from every row kind and drops missing ones', () => {
    const ids = songIds({
      ...rows(),
      lessonSongs: [{ song_id: 's1', status: 'started', notes: null }],
      assignments: [{ title: 'Ćwicz', status: 'not_started', due_date: null, song_id: null }],
      practice: [{ song_id: 's2', duration_minutes: 10, bpm_practiced: null }],
      progress: [{ song_id: 's1', part_label: 'refren', tempo_percent: 70, marked_at: AT }],
    });
    expect(ids).toEqual(['s1', 's2', 's1']);
  });
});

describe('buildBrief', () => {
  it('lists the previous lesson with its songs, titles resolved', () => {
    const brief = buildBrief(
      rows({ lessonSongs: [{ song_id: 's1', status: 'slow_tempo', notes: 'takty 9–16' }] })
    );
    expect(brief.previous_lesson?.notes).toBe('Refren wolniej');
    expect(brief.previous_lesson?.songs).toEqual([
      { title: 'Wonderwall', author: 'Oasis', status: 'slow_tempo', notes: 'takty 9–16' },
    ]);
  });

  it('has no previous lesson and empty lists for a new student', () => {
    const brief = buildBrief(rows({ lesson: null }));
    expect(brief.previous_lesson).toBeNull();
    expect(brief.open_assignments).toEqual([]);
    expect(brief.practice).toEqual({
      since: LESSON.scheduled_at,
      sessions: 0,
      minutes: 0,
      songs: [],
    });
    expect(brief.song_progress).toEqual([]);
  });

  it('sums practice per song, most practised first, with the highest tempo', () => {
    const brief = buildBrief(
      rows({
        practice: [
          { song_id: 's1', duration_minutes: 10, bpm_practiced: 70 },
          { song_id: 's2', duration_minutes: 25, bpm_practiced: null },
          { song_id: 's1', duration_minutes: 5, bpm_practiced: 80 },
          { song_id: null, duration_minutes: 15, bpm_practiced: null },
        ],
      })
    );
    expect(brief.practice.minutes).toBe(55);
    expect(brief.practice.sessions).toBe(4);
    expect(brief.practice.songs).toEqual([
      { title: 'Hey There Delilah', minutes: 25, sessions: 1, max_bpm: null },
      { title: 'Wonderwall', minutes: 15, sessions: 2, max_bpm: 80 },
    ]);
  });

  it('keeps only the newest tempo mark per song part', () => {
    const brief = buildBrief(
      rows({
        progress: [
          {
            song_id: 's1',
            part_label: 'refren',
            tempo_percent: 85,
            marked_at: '2026-12-08T10:00:00Z',
          },
          {
            song_id: 's1',
            part_label: 'refren',
            tempo_percent: 70,
            marked_at: '2026-12-02T10:00:00Z',
          },
          {
            song_id: 's1',
            part_label: 'zwrotka',
            tempo_percent: 60,
            marked_at: '2026-12-02T10:00:00Z',
          },
        ],
      })
    );
    expect(brief.song_progress.map((row) => [row.part_label, row.tempo_percent])).toEqual([
      ['refren', 85],
      ['zwrotka', 60],
    ]);
  });

  it('names a song that no longer exists instead of failing', () => {
    const brief = buildBrief(
      rows({
        assignments: [{ title: 'Riff', status: 'in_progress', due_date: null, song_id: 'gone' }],
      })
    );
    expect(brief.open_assignments[0].song_title).toBe('(utwór usunięty)');
  });
});

/**
 * Shell tests for SongDetail — the page-level component behind
 * /dashboard/songs/[id]. SongHero has its own dedicated test
 * (SongHero.test.tsx) covering the full "Edit song" link render
 * matrix in isolation, so this suite only smoke-checks that the hero renders
 * and that the shell forwards `canEdit` correctly. The rest focuses on what
 * the shell itself owns: role-gated sidebar content (Usage/Learners for
 * staff vs. Your Progress for students), the chords card, related songs, and
 * the inline content tabs (Chords & structure / Lyrics for everyone, plus
 * Production for teacher/admin only).
 */
import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import { SongDetail } from './SongDetail';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';
import type { Song } from '@/components/songs/types';
import { getSongChordReview } from '@/lib/services/song-chord-review-queries';
import { getSongDifficultyMetrics } from '@/lib/services/song-difficulty-queries';
import { listExercisesOfSong } from '@/lib/services/song-exercises';
import { listRecordingsOfSong } from '@/lib/services/song-recordings';
import { getSongMap } from '@/lib/services/song-segments-queries';
import { getSongTechniques } from '@/lib/services/song-techniques-queries';
import { getSongTranscription } from '@/lib/services/song-transcription-queries';
import type {
  RelatedSongRow,
  SongLearner,
  SongUsageStats,
  ViewerSongEntry,
} from '@/lib/services/song-detail-queries';

const mockFlags = { songExtras: true };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_SONG_EXTRAS() {
    return mockFlags.songExtras;
  },
}));

// The chord-sources card fetches its own review (SongChordSourcesCard.test.tsx covers it).
jest.mock('@/lib/services/song-chord-review-queries', () => ({
  getSongChordReview: jest.fn().mockResolvedValue(null),
}));

// The transcription card fetches its own data (SongTranscriptionCard.test.tsx covers it).
jest.mock('@/lib/services/song-transcription-queries', () => ({
  getSongTranscription: jest.fn().mockResolvedValue(null),
}));

// The techniques card and the suggested level, each with tests of its own.
jest.mock('@/lib/services/song-techniques-queries', () => ({
  getSongTechniques: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/lib/services/song-difficulty-queries', () => ({
  getSongDifficultyMetrics: jest.fn().mockResolvedValue(null),
}));

// And the exercises card (SongExercisesCard.test.tsx).
jest.mock('@/lib/services/song-exercises', () => ({
  listExercisesOfSong: jest.fn().mockResolvedValue([]),
}));

// And the teacher's recordings (recordings/SongRecordingsCard.test.tsx).
jest.mock('@/lib/services/song-recordings', () => ({
  listRecordingsOfSong: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/app/actions/song-recordings', () => ({
  addSongRecording: jest.fn(),
  deleteSongRecording: jest.fn(),
}));

// So does the song map card (SongMapCard.test.tsx).
jest.mock('@/lib/services/song-segments-queries', () => ({
  getSongMap: jest.fn().mockResolvedValue(null),
}));

const SONG = {
  id: 'song-abc',
  title: 'Wonderwall',
  author: 'Oasis',
  level: 'beginner',
  key: 'Em',
  chords: 'C G Am F',
  capo_fret: 2,
  tempo: 87,
  duration_ms: 258000,
  release_year: 1995,
  cover_image_url: null,
} as Song;

const STATS: SongUsageStats = {
  assignedTo: 5,
  learning: 12,
  usedInLessons: 12,
  inLibrarySince: '2026-01-15T00:00:00Z',
  avgMastery: 62,
};

const LEARNERS: SongLearner[] = [
  {
    studentId: 'student-1',
    fullName: 'Emma Smith',
    email: 'emma@strummy.app',
    status: 'started',
    totalPracticeMinutes: 90,
    lastPracticedAt: '2026-07-01T00:00:00Z',
  },
];

const RELATED: RelatedSongRow[] = [
  { id: 'song-related-1', title: 'Blackbird', author: 'The Beatles', songKey: 'D' },
];

describe('SongDetail shell', () => {
  it('offers a Tabs tab only when the song has tablature', async () => {
    const props = { stats: STATS, learners: LEARNERS, related: RELATED, sections: [] };
    const { unmount } = await renderServerTree(
      <SongDetail song={SONG} {...props} canSeeProduction={false} />
    );
    expect(screen.queryByRole('tab', { name: 'Tabs' })).not.toBeInTheDocument();
    unmount();

    const withTabs = { ...SONG, tab_notation: '[Main Riff]\ne|---0---|\nB|---1---|' } as Song;
    await renderServerTree(<SongDetail song={withTabs} {...props} canSeeProduction={false} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Tabs' }));
    expect(screen.getByText('Main Riff')).toBeInTheDocument();
    expect(screen.getByText('e|---0---|')).toBeInTheDocument();
  });

  describe('an exercise', () => {
    const EXERCISE = {
      ...SONG,
      title: 'Zmiana G–C–D',
      category: 'Ćwiczenia',
      notes: 'Zmieniaj chwyt na cztery.',
      tab_notation: 'e|-3-3-|\nB|-0-0-|',
    } as Song;
    const show = (song: Song) =>
      renderServerTree(
        <SongDetail
          song={song}
          stats={STATS}
          learners={LEARNERS}
          related={RELATED}
          sections={[]}
          canSeeProduction={false}
        />
      );
    const tabNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

    it('opens on its tab, with the hint on how to practise it above', async () => {
      await show(EXERCISE);
      expect(tabNames()).toEqual(['Chords & structure', 'Tabs']);
      const hint = screen.getByText('Zmieniaj chwyt na cztery.');
      const firstString = screen.getByText('e|-3-3-|');
      expect(screen.getByText('How to practise')).toBeInTheDocument();
      expect(hint.compareDocumentPosition(firstString)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('keeps the words on their own tab when it has some, and the hint in one place', async () => {
      await show({ ...EXERCISE, lyrics_with_chords: 'G    C\nraz dwa' } as Song);
      expect(screen.getByText('e|-3-3-|')).toBeInTheDocument();
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Lyrics' }));
      expect(screen.getByText('raz dwa')).toBeInTheDocument();
      expect(screen.queryByText('Zmieniaj chwyt na cztery.')).not.toBeInTheDocument();
    });

    it('without a tab looks like any song: chords first, notes under Lyrics', async () => {
      await show({ ...EXERCISE, tab_notation: ' \n' } as Song);
      expect(tabNames()).toEqual(['Chords & structure', 'Lyrics']);
      expect(screen.getByText('Am')).toBeInTheDocument();
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Lyrics' }));
      expect(screen.getByText('Zmieniaj chwyt na cztery.')).toBeInTheDocument();
      expect(screen.getByText('Notes')).toBeInTheDocument();
    });

    it('is told by its category: a song with a tab still opens on chords', async () => {
      await show({ ...EXERCISE, category: 'Rock' } as Song);
      expect(screen.getByRole('tab', { name: 'Chords & structure' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(screen.queryByText('e|-3-3-|')).not.toBeInTheDocument();
    });
  });

  it('shows the data-quality card only when a score is passed (admin)', async () => {
    const props = {
      song: SONG,
      stats: STATS,
      learners: LEARNERS,
      related: RELATED,
      sections: [],
      canSeeProduction: true,
    };
    const { unmount } = await renderServerTree(<SongDetail {...props} />);
    expect(screen.queryByText('Data quality')).not.toBeInTheDocument();
    unmount();

    await renderServerTree(
      <SongDetail
        {...props}
        admin={{
          quality: {
            id: SONG.id,
            score: 72,
            band: 'fair',
            failedRuleIds: ['song.key'],
            hasCriticalFailure: false,
          },
          labEntity: null,
        }}
      />
    );
    expect(screen.getByText('Data quality')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'No key' })).toHaveAttribute(
      'href',
      `/dashboard/songs/${SONG.id}/edit`
    );
    expect(screen.getByText(/^Set the key\./)).toBeInTheDocument();
  });

  it('renders the song title via the hero (smoke check)', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    expect(screen.getByRole('heading', { name: 'Wonderwall' })).toBeInTheDocument();
  });

  it('renders the parsed chord tokens from the song in the chords card', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.getByText('G')).toBeInTheDocument();
    expect(screen.getByText('Am')).toBeInTheDocument();
    expect(screen.getByText('F')).toBeInTheDocument();
  });

  it.each([
    // A small letter is a minor chord, H is B: what the chord map and the diagrams make of it too.
    ['{G,e,b,C}', ['G G-open', 'Em Em-open', 'Bm Bm-barre', 'C C-open']],
    ['a7 H7 G/H', ['Am7 Am7-open', 'B7 B7-open', 'G/B G-over-B-open']],
    ['fis, F#m', ['F#m Fsharpm-barre']],
    ['Zwrotka: a E Refren: C', ['Am Am-open', 'E E-open', 'C C-open']],
  ])('names and draws the chords of %p', async (chords, expected) => {
    const { container } = await renderServerTree(
      <SongDetail
        song={{ ...SONG, chords }}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    const drawn = [...container.querySelectorAll('svg[data-voicing]')].map(
      (svg) => `${svg.previousElementSibling?.textContent} ${svg.getAttribute('data-voicing')}`
    );
    expect(drawn).toEqual(expected);
  });

  it('teacher/admin view: renders Usage + Learners cards and the Production tab', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction
      />
    );
    expect(screen.getByText('Usage')).toBeInTheDocument();
    expect(screen.getByText('Students')).toBeInTheDocument();
    expect(screen.getByText('Emma S.')).toBeInTheDocument();
    expect(screen.queryByText('Progress')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Chords & structure',
      'Lyrics',
      'Production',
    ]);
    expect(screen.getByRole('tab', { name: 'Chords & structure' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('student view: renders Your Progress card and no Production tab', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    expect(screen.getByText('Progress')).toBeInTheDocument();
    expect(screen.queryByText('Usage')).not.toBeInTheDocument();
    expect(screen.queryByText('Students')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Chords & structure',
      'Lyrics',
    ]);
    expect(screen.queryByRole('tab', { name: 'Production' })).not.toBeInTheDocument();
  });

  it('asks for the transcription and the song map only for staff', async () => {
    const getTranscription = jest.mocked(getSongTranscription);
    const getMap = jest.mocked(getSongMap);
    getTranscription.mockClear();
    getMap.mockClear();
    const props = { song: SONG, stats: STATS, learners: LEARNERS, related: RELATED, sections: [] };

    await renderServerTree(<SongDetail {...props} canSeeProduction={false} />);
    expect(getTranscription).not.toHaveBeenCalled();
    expect(getMap).not.toHaveBeenCalled();

    await renderServerTree(<SongDetail {...props} canSeeProduction />);
    expect(getTranscription).toHaveBeenCalledWith('song-abc');
    expect(getMap).toHaveBeenCalledWith('song-abc');
  });

  it("plays the teacher's recordings and lets the viewer remove their own", async () => {
    jest.mocked(listRecordingsOfSong).mockResolvedValueOnce([
      {
        id: 'recording-1',
        kind: 'full',
        url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa',
        createdBy: 'teacher-1',
      },
    ]);
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        viewerProfileId="teacher-1"
        canSeeProduction
        canEdit
      />
    );
    expect(listRecordingsOfSong).toHaveBeenCalledWith(SONG.id);
    expect(screen.getByTitle('Recording: Whole song')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete recording: Whole song' })
    ).toBeInTheDocument();
  });

  it('counts everyone who is learning the song, not only the few it lists', async () => {
    const props = { song: SONG, stats: STATS, learners: LEARNERS, related: RELATED, sections: [] };
    await renderServerTree(<SongDetail {...props} canSeeProduction />);
    expect(screen.getByText('Learning · 12')).toBeInTheDocument();
  });

  it('renders related songs linking to their own detail page', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    const link = screen.getByRole('link', { name: /Blackbird/ });
    expect(link).toHaveAttribute('href', '/dashboard/songs/song-related-1');
  });

  it('omits the "Edit song" link by default (canEdit not passed — students)', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    expect(screen.queryByRole('link', { name: 'Edit song' })).not.toBeInTheDocument();
  });

  it('forwards canEdit to the hero, rendering an "Edit song" link to the edit route', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction
        canEdit
      />
    );
    const link = screen.getByRole('link', { name: 'Edit song' });
    expect(link).toHaveAttribute('href', '/dashboard/songs/song-abc/edit');
  });

  it('does not render lyrics content on the Lyrics tab when the song has no lyrics_with_chords', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    fireEvent.mouseDown(screen.getByRole('tab', { name: /lyrics/i }));
    expect(screen.queryByText('Today is gonna be the day')).not.toBeInTheDocument();
  });

  it('renders the lyrics card on the Lyrics tab when the song has lyrics_with_chords (students see it too)', async () => {
    const withLyrics = {
      ...SONG,
      lyrics_with_chords: '[Verse 1]\nC        G\nToday is gonna be the day',
    } as Song;
    await renderServerTree(
      <SongDetail
        song={withLyrics}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    fireEvent.mouseDown(screen.getByRole('tab', { name: /lyrics/i }));
    expect(screen.getByText('Today is gonna be the day')).toBeInTheDocument();
  });

  it('renders the Resources card with external links (students see it too)', async () => {
    const withLinks = {
      ...SONG,
      ultimate_guitar_link: 'https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-27596',
      youtube_url: 'https://www.youtube.com/watch?v=bx1Bh8ZvH84',
      spotify_link_url: null,
      tiktok_short_url: null,
    } as Song;
    await renderServerTree(
      <SongDetail
        song={withLinks}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    expect(screen.getByText('Resources')).toBeInTheDocument();
    expect(screen.getByText('Ultimate Guitar tab')).toBeInTheDocument();
    expect(screen.getByText('YouTube video')).toBeInTheDocument();
    expect(screen.queryByText('Spotify')).not.toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Open →' });
    expect(links[0]).toHaveAttribute(
      'href',
      'https://tabs.ultimate-guitar.com/tab/oasis/wonderwall-chords-27596'
    );
    expect(links[0]).toHaveAttribute('target', '_blank');
  });

  it('does not render the Resources card when the song has no links', async () => {
    await renderServerTree(
      <SongDetail
        song={SONG}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    expect(screen.queryByText('Resources')).not.toBeInTheDocument();
  });

  it('renders the Notes card on the Lyrics tab when the song has notes, and omits it otherwise', async () => {
    const withNotes = { ...SONG, notes: 'Capo 4; 60 BPM' } as Song;
    const { rerender } = await renderServerTree(
      <SongDetail
        song={withNotes}
        stats={STATS}
        learners={LEARNERS}
        related={RELATED}
        sections={[]}
        canSeeProduction={false}
      />
    );
    fireEvent.mouseDown(screen.getByRole('tab', { name: /lyrics/i }));
    expect(screen.getByText('Notes')).toBeInTheDocument();
    expect(screen.getByText('Capo 4; 60 BPM')).toBeInTheDocument();

    rerender(
      await resolveServerTree(
        <SongDetail
          song={SONG}
          stats={STATS}
          learners={LEARNERS}
          related={RELATED}
          sections={[]}
          canSeeProduction={false}
        />
      )
    );
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();
  });
});

describe('SongDetail without the extras (SHOW_SONG_EXTRAS off)', () => {
  beforeEach(() => {
    mockFlags.songExtras = false;
    jest.clearAllMocks();
  });
  afterEach(() => {
    mockFlags.songExtras = true;
  });

  const props = {
    song: { ...SONG, level: null } as Song,
    stats: STATS,
    learners: LEARNERS,
    related: RELATED,
    sections: [],
    canSeeHarmony: true,
  };
  const EXTRAS = [/harmony is doing/i, 'Usage', /^Related/i, /Blackbird/, /^Song card/];
  const expectNoExtras = () => {
    for (const text of EXTRAS) expect(screen.queryByText(text)).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Chords & structure',
      'Lyrics',
    ]);
    for (const query of [getSongMap, getSongTranscription, getSongChordReview]) {
      expect(query).not.toHaveBeenCalled();
    }
    for (const query of [listExercisesOfSong, getSongTechniques, getSongDifficultyMetrics]) {
      expect(query).not.toHaveBeenCalled();
    }
  };

  it('leaves staff the core: chords, sections, learners, assigning and recordings', async () => {
    await renderServerTree(<SongDetail {...props} canSeeProduction canEdit />);
    expectNoExtras();
    expect(screen.getByText('Am')).toBeInTheDocument();
    expect(screen.getByText('Learning · 12')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit song' })).toBeInTheDocument();
    expect(listRecordingsOfSong).toHaveBeenCalledWith(SONG.id);
  });

  it('leaves a student their stage, also for a song of their repertoire', async () => {
    const entry = {
      status: 'started',
      totalPracticeMinutes: 0,
      isRemovable: true,
    } as ViewerSongEntry;
    await renderServerTree(
      <SongDetail {...props} canSeeProduction={false} canPickToLearn viewerEntry={entry} />
    );
    expectNoExtras();
    expect(screen.getByText('Progress')).toBeInTheDocument();
    expect(screen.getByText(/In your repertoire/)).toBeInTheDocument();
  });
});

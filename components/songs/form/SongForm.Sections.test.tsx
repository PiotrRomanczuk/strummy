import { screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { SongFormSections } from './SongForm.Sections';
import { SongFormAside } from './SongForm.Aside';
import { useSongFormState } from './useSongFormState';
import {
  SONG_FORM_SECTIONS,
  countSongFormSections,
  formatSongFormCount,
} from './song-form-sections.helpers';

jest.mock('@/lib/config/features', () => ({ SHOW_AI_FEATURES: false }));
jest.mock('@/app/actions/ai', () => ({
  generateSongNotesStream: jest.fn(),
  enhanceSongNotesStream: jest.fn(),
}));

const Harness = () => {
  const form = useSongFormState({ title: 'Wonderwall', author: 'Oasis' });
  return (
    <>
      <form>
        <SongFormSections form={form} pending={false} checkDuplicates={false} />
      </form>
      <SongFormAside form={form} />
    </>
  );
};

const sectionCount = (id: string) => screen.getByTestId(`song-section-count-${id}`);
const asideCount = (id: string) => screen.getByTestId(`song-completion-${id}`);

describe('song form counters', () => {
  it('shows the same x / y on the section tag and in the preview for all four sections', () => {
    renderWithIntl(<Harness />);
    for (const { id, total } of SONG_FORM_SECTIONS) {
      expect(sectionCount(id).textContent).toBe(asideCount(id).textContent);
      expect(sectionCount(id).textContent).toContain(`/ ${total}`);
    }
    expect(sectionCount('essentials')).toHaveTextContent('2 / 4');
  });

  it('counts the content section out of 4 and follows what is typed', () => {
    renderWithIntl(<Harness />);
    expect(sectionCount('content')).toHaveTextContent('0 / 4');

    fireEvent.change(document.querySelector('textarea[name="lyrics_with_chords"]')!, {
      target: { value: '[Verse]' },
    });
    fireEvent.change(document.querySelector('textarea[name="tab_notation"]')!, {
      target: { value: 'e|---0---|' },
    });

    expect(sectionCount('content')).toHaveTextContent('2 / 4');
    expect(asideCount('content')).toHaveTextContent('2 / 4');
  });

  it('marks a full section with a check mark in both places', () => {
    renderWithIntl(<Harness />);
    fireEvent.change(document.querySelector('input[name="key"], select[name="key"]')!, {
      target: { value: 'Em' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Intermediate' }));
    expect(within(sectionCount('essentials').parentElement!).getByText('4 / 4 ✓')).toBeVisible();
    expect(asideCount('essentials')).toHaveTextContent('4 / 4 ✓');
  });
});

describe('countSongFormSections', () => {
  const empty = {
    title: '',
    author: '',
    level: '',
    key: '',
    youtubeUrl: '',
    spotifyLinkUrl: '',
    ultimateGuitarLink: '',
    tiktokShortUrl: '',
    capoFret: null,
    tempo: null,
    timeSignature: null,
    releaseYear: null,
    strumming: '',
    chords: [],
    lyrics: '',
    tabs: '',
    notes: '',
    coverImageUrl: null,
  };

  it('counts a capo of 0 as filled, because null is "not set"', () => {
    expect(countSongFormSections({ ...empty, capoFret: 0 }).musical).toBe(1);
  });

  it('never exceeds the section totals', () => {
    const full = countSongFormSections({
      title: 'a',
      author: 'a',
      level: 'beginner',
      key: 'C',
      youtubeUrl: 'u',
      spotifyLinkUrl: 'u',
      ultimateGuitarLink: 'u',
      tiktokShortUrl: 'u',
      capoFret: 1,
      tempo: 1,
      timeSignature: 4,
      releaseYear: 2000,
      strumming: 'D U',
      chords: ['C'],
      lyrics: 'l',
      tabs: 't',
      notes: 'n',
      coverImageUrl: 'c',
    });
    for (const { id, total } of SONG_FORM_SECTIONS) expect(full[id]).toBe(total);
  });

  it('formats a full section with a check mark', () => {
    expect(formatSongFormCount(4, 4)).toBe('4 / 4 ✓');
    expect(formatSongFormCount(2, 4)).toBe('2 / 4');
  });
});

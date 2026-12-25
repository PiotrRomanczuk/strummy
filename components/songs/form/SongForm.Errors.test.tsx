import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { SongFormSections } from './SongForm.Sections';
import { useSongFormState } from './useSongFormState';

jest.mock('@/lib/config/features', () => ({ SHOW_AI_FEATURES: false }));
jest.mock('@/app/actions/ai', () => ({
  generateSongNotesStream: jest.fn(),
  enhanceSongNotesStream: jest.fn(),
}));

const Harness = ({ errors }: { errors: Record<string, string> }) => {
  const form = useSongFormState();
  return (
    <form>
      <SongFormSections form={form} errors={errors} pending={false} checkDuplicates={false} />
    </form>
  );
};

describe('song form field errors', () => {
  it('renders the text under the field it belongs to and links it to the control', () => {
    renderWithIntl(<Harness errors={{ title: 'Enter the song title.' }} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Enter the song title.');
    const title = document.querySelector('input[name="title"]')!;
    expect(title).toHaveAttribute('aria-describedby', alert.id);
    expect(title).toHaveAttribute('aria-invalid', 'true');
  });

  it.each([
    'title',
    'author',
    'level',
    'key',
    'category',
    'youtube_url',
    'spotify_link_url',
    'ultimate_guitar_link',
    'tiktok_short_url',
    'capo_fret',
    'tempo',
    'time_signature',
    'release_year',
    'strumming_pattern',
    'chords',
    'lyrics_with_chords',
    'tab_notation',
    'notes',
    'cover_image_url',
  ])('a rejected %s is explained on the page', (field) => {
    renderWithIntl(<Harness errors={{ [field]: `Wrong ${field}` }} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(`Wrong ${field}`);

    const control = document.querySelector(`[name="${field}"]:not([type="hidden"])`);
    if (control) expect(control).toHaveAttribute('aria-describedby', alert.id);
  });

  it('shows no error text for a field that has none', () => {
    renderWithIntl(<Harness errors={{}} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the schema limits on the controls', () => {
    renderWithIntl(<Harness errors={{}} />);
    expect(document.querySelector('input[name="title"]')).toHaveAttribute('maxlength', '200');
    expect(document.querySelector('input[name="author"]')).toHaveAttribute('maxlength', '100');
    expect(document.querySelector('textarea[name="notes"]')).toHaveAttribute('maxlength', '4000');
    expect(document.querySelector('input[name="category"]')).toHaveAttribute('maxlength', '50');
    expect(document.querySelector('input[name="tempo"]')).toHaveAttribute('min', '20');
    expect(document.querySelector('input[name="tempo"]')).toHaveAttribute('max', '300');
    expect(document.querySelector('input[name="release_year"]')).toHaveAttribute('min', '1500');
  });

  it('counts the notes characters under the field', () => {
    renderWithIntl(<Harness errors={{}} />);
    fireEvent.change(document.querySelector('textarea[name="notes"]')!, {
      target: { value: 'abc' },
    });
    expect(screen.getByText('3 / 4000')).toBeInTheDocument();
  });
});

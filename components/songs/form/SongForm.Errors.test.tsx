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

/** Widgets that post a hidden input: no single control carries their error. */
const WIDGET_FIELDS = [
  ['level', 'Difficulty'],
  ['capo_fret', 'Capo (fret)'],
  ['strumming_pattern', 'Strumming pattern'],
  ['chords', 'Chords'],
  ['cover_image_url', 'Images'],
] as const;

const controlOf = (field: string) =>
  document.querySelector(`[name="${field}"]:not([type="hidden"])`);

describe('song form field errors', () => {
  it.each([
    'title',
    'author',
    'key',
    'category',
    'youtube_url',
    'spotify_link_url',
    'ultimate_guitar_link',
    'tiktok_short_url',
    'tempo',
    'time_signature',
    'release_year',
    'lyrics_with_chords',
    'tab_notation',
    'notes',
  ])('a rejected %s is explained on the page', (field) => {
    renderWithIntl(<Harness errors={{ [field]: `Wrong ${field}` }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(`Wrong ${field}`);

    const control = controlOf(field);
    expect(control).toBeInTheDocument();
    expect(control).toBeInvalid();
    expect(control).toHaveAccessibleDescription(`Wrong ${field}`);
  });

  it.each(WIDGET_FIELDS)('a rejected %s is explained on the page', (field, label) => {
    renderWithIntl(<Harness errors={{ [field]: `Wrong ${field}` }} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(`Wrong ${field}`);
    // Under its own field: the block that holds the message holds that field's label.
    expect(alert.parentElement?.querySelector('[data-slot="label"]')).toHaveTextContent(label);
    expect(controlOf(field)).not.toBeInTheDocument();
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

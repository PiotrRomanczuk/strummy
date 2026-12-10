import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { saveSongSection } from '@/app/actions/song-sections';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { EditSongSectionModal } from './EditSongSectionModal';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/song-sections', () => ({
  saveSongSection: jest.fn().mockResolvedValue({ success: true }),
  deleteSongSection: jest.fn(),
}));

describe('EditSongSectionModal', () => {
  it('sends the type picked in the shadcn Select with the form', async () => {
    renderWithIntl(<EditSongSectionModal songId="song-1" section={null} onClose={jest.fn()} />);

    // The named Select keeps a native field for the form; opening the Radix list in
    // jsdom costs seconds per test, so the value goes in through that field.
    const native = document.querySelector('select[name="section_type"]') as HTMLSelectElement;
    fireEvent.change(native, { target: { value: 'chorus' } });
    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveTextContent('Chorus');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveSongSection).toHaveBeenCalled());
    expect(jest.mocked(saveSongSection).mock.calls[0][0]).toMatchObject({
      song_id: 'song-1',
      section_type: 'chorus',
    });
  });
});

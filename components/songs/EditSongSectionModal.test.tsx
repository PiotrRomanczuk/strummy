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

// Radix Select needs these jsdom gaps filled to open.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

describe('EditSongSectionModal', () => {
  it('sends the type picked in the shadcn Select with the form', async () => {
    renderWithIntl(<EditSongSectionModal songId="song-1" section={null} onClose={jest.fn()} />);

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Type' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('option', { name: 'Chorus' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveSongSection).toHaveBeenCalled());
    expect(jest.mocked(saveSongSection).mock.calls[0][0]).toMatchObject({
      song_id: 'song-1',
      section_type: 'chorus',
    });
  });
});

import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { SongNotesCard } from './SongNotesCard';

describe('SongNotesCard', () => {
  it('sets the lines of a hint apart, one paragraph each', async () => {
    await renderServerTree(
      <SongNotesCard notes={'Step 1: listen.\n\nDone when it rings.'} isHint />
    );

    const lines = screen.getAllByRole('paragraph').map((line) => line.textContent);
    expect(lines).toEqual(['Step 1: listen.', 'Done when it rings.']);
  });

  it('prints the notes of a song as they were typed', async () => {
    const typed = 'Capo 4\n\n  60 BPM';
    await renderServerTree(<SongNotesCard notes={typed} />);

    expect(screen.getByText(/Capo 4/).textContent).toBe(typed);
  });

  it('renders nothing without notes', async () => {
    const { container } = await renderServerTree(<SongNotesCard notes="  " isHint />);
    expect(container).toBeEmptyDOMElement();
  });
});

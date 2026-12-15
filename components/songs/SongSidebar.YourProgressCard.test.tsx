import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { ViewerSongEntry } from '@/lib/services/song-detail-queries';

import { YourProgressCard } from './SongSidebar.YourProgressCard';

const entry = (status: ViewerSongEntry['status']) =>
  ({ status, totalPracticeMinutes: 0, isRemovable: false }) as ViewerSongEntry;

describe('YourProgressCard', () => {
  it('names the stage, "stage N of 5" and the next stage', async () => {
    await renderServerTree(<YourProgressCard entry={entry('remembered')} canPick />);
    expect(screen.getByText('Remembered')).toBeInTheDocument();
    expect(screen.getByText(/stage 3 of 5/)).toBeInTheDocument();
    expect(screen.getByText(/^Next: /)).toBeInTheDocument();
  });

  it('has no next stage once mastered', async () => {
    await renderServerTree(<YourProgressCard entry={entry('mastered')} canPick />);
    expect(screen.getByText(/stage 5 of 5/)).toBeInTheDocument();
    expect(screen.queryByText(/^Next:/)).not.toBeInTheDocument();
  });

  it('says the song is not in the repertoire, by who can add it', async () => {
    const { unmount } = await renderServerTree(<YourProgressCard entry={null} canPick />);
    expect(screen.getByText(/add it/i)).toBeInTheDocument();
    unmount();
    await renderServerTree(<YourProgressCard entry={null} canPick={false} />);
    expect(screen.getByText(/ask your teacher/i)).toBeInTheDocument();
  });
});

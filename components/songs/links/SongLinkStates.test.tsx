/** A teacher's queue holds only the songs they added, so its texts do not speak of the whole library. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { SongLinkHeader } from './SongLinkHeader';
import { SongLinkAllLinked } from './SongLinkStates';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

describe('the queue of songs without a recording', () => {
  it.each([
    [
      true,
      'Every song you added has its recording.',
      /^These songs you added have no YouTube link/,
    ],
    [false, 'Every song has its recording.', /^These songs have no YouTube link/],
  ])('own songs only: %s', async (isOwnOnly, empty, intro) => {
    await renderServerTree(
      <>
        <SongLinkHeader total={0} isOwnOnly={isOwnOnly} />
        <SongLinkAllLinked isOwnOnly={isOwnOnly} />
      </>
    );
    expect(screen.getByText(empty)).toBeInTheDocument();
    expect(screen.getByText(intro)).toBeInTheDocument();
  });
});

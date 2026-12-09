import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongDetailContentTabs } from './SongDetail.ContentTabs';

let mockQuery = '';
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mockQuery),
}));

const renderTabs = (props: { tabs?: boolean; production?: boolean } = {}) =>
  renderWithIntl(
    <SongDetailContentTabs
      chords={<p>chords body</p>}
      lyrics={<p>lyrics body</p>}
      tabs={props.tabs ? <p>tabs body</p> : undefined}
      production={props.production ? <p>production body</p> : undefined}
    />
  );

describe('SongDetailContentTabs', () => {
  beforeEach(() => {
    mockQuery = '';
    window.history.replaceState(null, '', '/dashboard/songs/x');
  });

  it('opens on chords by default', () => {
    renderTabs();
    expect(screen.getByText('chords body')).toBeInTheDocument();
  });

  it('opens the tab named in ?tab=', () => {
    mockQuery = 'tab=lyrics';
    renderTabs();
    expect(screen.getByText('lyrics body')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Lyrics' })).toHaveAttribute('aria-selected', 'true');
  });

  it('falls back to chords for a tab this viewer does not have', () => {
    mockQuery = 'tab=production';
    renderTabs();
    expect(screen.getByText('chords body')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Production' })).not.toBeInTheDocument();
  });

  it('writes the chosen tab to the address, and drops it for chords', () => {
    renderTabs({ production: true });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Production' }));
    expect(screen.getByText('production body')).toBeInTheDocument();
    expect(window.location.search).toBe('?tab=production');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Chords & structure' }));
    expect(window.location.search).toBe('');
  });
});

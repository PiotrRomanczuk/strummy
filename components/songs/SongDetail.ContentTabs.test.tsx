import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongDetailContentTabs, type SongTab } from './SongDetail.ContentTabs';

let mockQuery = '';
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mockQuery),
}));

type Shown = { lyrics?: boolean; tabs?: boolean; production?: boolean; defaultTab?: SongTab };
const renderTabs = ({ lyrics = true, tabs, production, defaultTab }: Shown = {}) =>
  renderWithIntl(
    <SongDetailContentTabs
      chords={<p>chords body</p>}
      lyrics={lyrics ? <p>lyrics body</p> : undefined}
      tabs={tabs ? <p>tabs body</p> : undefined}
      production={production ? <p>production body</p> : undefined}
      defaultTab={defaultTab}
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
    expect(screen.queryByText('lyrics body')).not.toBeInTheDocument();
  });

  it('switches to Lyrics on click and back to the chords', () => {
    renderTabs();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Lyrics' }));
    expect(screen.getByText('lyrics body')).toBeInTheDocument();
    expect(screen.queryByText('chords body')).not.toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Chords & structure' }));
    expect(screen.getByText('chords body')).toBeInTheDocument();
    expect(screen.queryByText('lyrics body')).not.toBeInTheDocument();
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

  it('opens on the tab it is told to, and then that one has no parameter', () => {
    renderTabs({ tabs: true, defaultTab: 'tabs' });
    expect(screen.getByText('tabs body')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Chords & structure' }));
    expect(screen.getByText('chords body')).toBeInTheDocument();
    expect(window.location.search).toBe('?tab=chords');
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Tabs' }));
    expect(window.location.search).toBe('');
  });

  it('opens the chords of such a song from a link to them', () => {
    mockQuery = 'tab=chords';
    renderTabs({ tabs: true, defaultTab: 'tabs' });
    expect(screen.getByText('chords body')).toBeInTheDocument();
  });

  it('shows no Lyrics tab when there is nothing to put in it', () => {
    mockQuery = 'tab=lyrics';
    renderTabs({ lyrics: false, tabs: true, defaultTab: 'tabs' });
    expect(screen.queryByRole('tab', { name: 'Lyrics' })).not.toBeInTheDocument();
    expect(screen.getByText('tabs body')).toBeInTheDocument();
  });
});

/**
 * SongHero's "Edit song" link and "Delete song" button are both gated behind
 * `canEdit` (teacher/admin only — wired from `isAdmin || isTeacher` in
 * app/dashboard/songs/[id]/page.tsx). This locks in that they render when
 * allowed, point at/act on the right song, and — critically — stay absent by
 * default so students never see them.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { SongHero } from './SongHero';
import type { Song } from '@/components/songs/types';

jest.mock('@/lib/services/song-timing-queries', () => ({
  getSongTiming: jest.fn().mockResolvedValue(null),
}));

const SONG = { id: 'song-abc', title: 'Wonderwall' } as Song;
const SOTW = /Song of the Week/i;

describe('SongHero — edit link gating', () => {
  it('renders no "Edit song" link when canEdit is omitted (students)', async () => {
    await renderServerTree(<SongHero song={SONG} />);
    expect(screen.queryByRole('link', { name: 'Edit song' })).not.toBeInTheDocument();
  });

  it('renders no "Edit song" link when canEdit is false', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit={false} />);
    expect(screen.queryByRole('link', { name: 'Edit song' })).not.toBeInTheDocument();
  });

  it('renders an "Edit song" link to the edit route when canEdit is true', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit />);
    const link = screen.getByRole('link', { name: 'Edit song' });
    expect(link).toHaveAttribute('href', '/dashboard/songs/song-abc/edit');
  });
});

describe('SongHero — delete button gating', () => {
  it('renders no "Delete song" button when canEdit is omitted (students)', async () => {
    await renderServerTree(<SongHero song={SONG} />);
    expect(screen.queryByRole('button', { name: 'Delete song' })).not.toBeInTheDocument();
  });

  it('renders no "Delete song" button when canEdit is false', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit={false} />);
    expect(screen.queryByRole('button', { name: 'Delete song' })).not.toBeInTheDocument();
  });

  it('puts "Delete song" in the More menu when canEdit is true', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit />);
    expect(screen.queryByRole('menuitem', { name: 'Delete song' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /More/ }));
    expect(screen.getByRole('menuitem', { name: 'Delete song' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toBeInTheDocument();
  });

  it('has no More menu for a student', async () => {
    await renderServerTree(<SongHero song={SONG} canOpenCard />);
    expect(screen.queryByRole('button', { name: /More/ })).not.toBeInTheDocument();
  });
  it('links staff to the song card, whatever the analysis', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit />);
    expect(screen.getByRole('link', { name: /Song card/ })).toHaveAttribute(
      'href',
      '/dashboard/songs/song-abc/card'
    );
  });

  it('gives a student the song card link only for a song of their repertoire', async () => {
    const { unmount } = await renderServerTree(<SongHero song={SONG} />);
    expect(screen.queryByRole('link', { name: /Song card/ })).not.toBeInTheDocument();
    unmount();
    await renderServerTree(<SongHero song={SONG} canOpenCard />);
    expect(screen.getByRole('link', { name: /Song card/ })).toBeInTheDocument();
  });

  it('leaves song of the week out of More for a teacher', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit />);
    await userEvent.click(screen.getByRole('button', { name: /More/ }));
    expect(screen.getByRole('menuitem', { name: 'Delete song' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: SOTW })).not.toBeInTheDocument();
  });

  it('puts song of the week in More for an admin', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit canSetSongOfTheWeek />);
    await userEvent.click(screen.getByRole('button', { name: /More/ }));
    expect(screen.getByRole('menuitem', { name: SOTW })).toBeInTheDocument();
  });
});

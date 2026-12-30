/**
 * SongHero's "Edit song" link and "Delete song" button are both gated behind
 * `canEdit` (the teacher who added the song, or an admin — wired in
 * app/dashboard/songs/[id]/page.tsx). This locks in that they render when
 * allowed, point at/act on the right song, and — critically — stay absent by
 * default so students never see them.
 */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { SongHero } from './SongHero';
import type { Song } from '@/components/songs/types';

jest.mock('@/lib/services/song-timing-queries', () => ({
  getSongTiming: jest.fn().mockResolvedValue(null),
}));

/**
 * A light stand-in for the Radix dropdown: closed until the trigger is clicked,
 * then a menu of items. Once a real Radix menu has opened, jsdom spends ~8 s per
 * test matching `:fullscreen` selectors; what is asserted here is which items
 * each role gets, not Radix itself.
 */
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  type Children = { children?: React.ReactNode };
  const Open = React.createContext<[boolean, (open: boolean) => void]>([false, () => {}]);
  return {
    DropdownMenu: ({ children }: Children) => {
      const state = React.useState(false);
      return <Open.Provider value={state}>{children}</Open.Provider>;
    },
    DropdownMenuTrigger: ({ children }: Children) => {
      const [, setOpen] = React.useContext(Open);
      const child = React.Children.only(children) as React.ReactElement<{ onClick?: () => void }>;
      return React.cloneElement(child, { onClick: () => setOpen(true) });
    },
    DropdownMenuContent: ({ children }: Children) =>
      React.useContext(Open)[0] ? <div role="menu">{children}</div> : null,
    DropdownMenuItem: ({ children, onSelect }: Children & { onSelect?: () => void }) => (
      <div role="menuitem" onClick={onSelect}>
        {children}
      </div>
    ),
    DropdownMenuSeparator: () => <hr />,
  };
});

const SONG = { id: 'song-abc', title: 'Wonderwall' } as Song;
const SOTW = /Song of the Week/i;

const openMore = () => fireEvent.click(screen.getByRole('button', { name: /More/ }));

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
    openMore();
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
    openMore();
    expect(screen.getByRole('menuitem', { name: 'Delete song' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: SOTW })).not.toBeInTheDocument();
  });

  it('puts song of the week in More for an admin', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit canSetSongOfTheWeek />);
    openMore();
    expect(screen.getByRole('menuitem', { name: SOTW })).toBeInTheDocument();
  });

  it("offers a teacher a copy of someone else's song, with the reason, and no edit or delete", async () => {
    await renderServerTree(<SongHero song={SONG} canCopy />);
    expect(screen.getByRole('button', { name: 'Make my own copy' })).toBeInTheDocument();
    expect(
      screen.getByText(/Only the teacher who added it or an admin can change it/)
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit song' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More/ })).not.toBeInTheDocument();
  });

  it('says nothing about copies on a song of their own', async () => {
    await renderServerTree(<SongHero song={SONG} canEdit canCopy />);
    expect(screen.queryByTestId('song-copy-button')).not.toBeInTheDocument();
    expect(screen.queryByText(/This song is shared/)).not.toBeInTheDocument();
  });
});

import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useTranslations } from 'next-intl';

import type { Song } from '@/components/songs/types';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongsListPanelHero } from './SongsList.Panel.Hero';

const SONG = {
  id: 's1',
  title: 'Wonderwall',
  author: 'Oasis',
  level: 'beginner',
  key: 'Em',
  category: 'Rock',
  release_year: 1995,
  capo_fret: 2,
  tempo: 87,
  duration_ms: 258000,
  strumming_pattern: 'D D U U D U',
  cover_image_url: null,
} as unknown as Song;

const Hero = () => {
  const t = useTranslations('Songs');
  return <SongsListPanelHero song={SONG} title="Wonderwall" t={t} />;
};

describe('SongsListPanelHero', () => {
  it('shows the four stats and the tags of the open song', () => {
    renderWithIntl(<Hero />);
    expect(screen.getByText('Wonderwall')).toBeInTheDocument();
    expect(screen.getByText('Oasis')).toBeInTheDocument();
    expect(screen.getByText('Em')).toBeInTheDocument();
    expect(screen.getByText('4:18')).toBeInTheDocument();
    expect(screen.getByText('Rock · 1995')).toBeInTheDocument();
    expect(screen.getByText('D D U U D U')).toBeInTheDocument();
  });

  it('uses no inline styles beyond the cover thumbnail', () => {
    const { container } = renderWithIntl(<Hero />);
    const styled = container.querySelectorAll('[style]');
    expect([...styled].every((el) => el.getAttribute('aria-hidden') === 'true')).toBe(true);
  });
});

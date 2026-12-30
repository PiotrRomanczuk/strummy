/**
 * SongChordsCard: the "new for you" line (#1140) shows only when the page
 * passes shapes — a student with the chord map on — and says which shapes this
 * song adds, or that the student knows them all.
 */
import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { SongChordsCard } from './SongChordsCard';

const renderCard = (newShapes?: string[] | null) =>
  renderServerTree(
    <SongChordsCard
      songId="s1"
      title="Wonderwall"
      chordTokens={['Em', 'G']}
      newShapes={newShapes}
    />
  );

describe('SongChordsCard — new for you', () => {
  it('names the shapes this song adds for the student', async () => {
    await renderCard(['F', 'Bm']);
    expect(screen.getByText('New for you: F, Bm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Chord map →' })).toHaveAttribute(
      'href',
      '/dashboard/chord-map'
    );
  });

  it('says so when the student knows every shape', async () => {
    await renderCard([]);
    expect(screen.getByText(/already know every shape/)).toBeInTheDocument();
  });

  it('shows no line for staff or a student without the chord map', async () => {
    await renderCard(null);
    expect(screen.queryByText(/New for you|already know/)).not.toBeInTheDocument();
  });
});

describe('SongChordsCard — empty state by role', () => {
  const renderEmpty = (emptyFor?: 'editor' | 'reader' | 'student' | 'other') =>
    renderServerTree(
      <SongChordsCard songId="s1" title="Wonderwall" chordTokens={[]} emptyFor={emptyFor} />
    );

  it("tells a teacher on someone else's song that there are none, without an edit link", async () => {
    await renderEmpty('reader');
    expect(screen.getByText('No chords yet.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('offers the teacher "Edit song"', async () => {
    await renderEmpty('editor');
    expect(screen.getByText('No chords yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit song' })).toHaveAttribute(
      'href',
      '/dashboard/songs/s1/edit'
    );
  });

  it('tells a student to wait for the teacher, with no edit link', async () => {
    await renderEmpty('student');
    expect(screen.getByText(/Your teacher has not added chords/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit song' })).not.toBeInTheDocument();
  });

  it('points a parent to the repertoire', async () => {
    await renderEmpty('other');
    expect(screen.getByText(/not in the repertoire/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});

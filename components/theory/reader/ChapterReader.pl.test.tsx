/** The chapter reader in Polish: header, position, draft label, states and navigation. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { ChapterReader } from './ChapterReader';
import type { ChapterPosition } from './chapter-reader.helpers';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => <div>{children}</div>,
}));

const position = (over: Partial<ChapterPosition> = {}): ChapterPosition => ({
  isFound: true,
  position: 2,
  total: 6,
  prev: { id: 'l-1', title: 'Dźwięki i ich nazwy' },
  next: { id: 'l-3', title: 'Akordy durowe i molowe' },
  isLast: false,
  percent: 33,
  ...over,
});

const lesson = {
  id: 'l-2',
  title: 'Interwały',
  excerpt: 'Odległości między dźwiękami.',
  content: 'Treść',
  is_published: true,
};

const renderReader = (
  props: {
    lesson?: Partial<typeof lesson>;
    position?: ChapterPosition;
    isStaff?: boolean;
    canEdit?: boolean;
  } = {}
) =>
  renderPolish(
    <ChapterReader
      courseId="c-1"
      courseTitle="Podstawy harmonii"
      lesson={{ ...lesson, ...props.lesson }}
      position={props.position ?? position()}
      isStaff={props.isStaff ?? false}
      canEdit={props.canEdit ?? false}
    />
  );

describe('ChapterReader (pl)', () => {
  it('shows the way back, the position and the excerpt', () => {
    renderReader();
    expect(screen.getByRole('link', { name: /Podstawy harmonii/ })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1'
    );
    expect(screen.getByText('Rozdział 2 z 6')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('Odległości między dźwiękami.')).toBeInTheDocument();
  });

  it('hides draft label and edit button from a student', () => {
    renderReader({ lesson: { is_published: false } });
    expect(screen.queryByText('Szkic')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edytuj' })).not.toBeInTheDocument();
  });

  it('shows the draft label, but no edit button, to a teacher who is not the author', () => {
    renderReader({ lesson: { is_published: false }, isStaff: true });
    expect(screen.getByText('Szkic')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edytuj' })).not.toBeInTheDocument();
  });

  it('shows the draft label and edit button to the author', () => {
    renderReader({ lesson: { is_published: false }, isStaff: true, canEdit: true });
    expect(screen.getByText('Szkic')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edytuj' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1/l-2/edit'
    );
  });

  it('shows a note for empty content', () => {
    renderReader({ lesson: { content: '  ' } });
    expect(screen.getByText('Ten rozdział nie ma jeszcze treści.')).toBeInTheDocument();
  });

  it('links to the neighbours', () => {
    renderReader();
    expect(screen.getByRole('link', { name: 'Akordy durowe i molowe' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1/l-3'
    );
    expect(screen.getByRole('link', { name: 'Dźwięki i ich nazwy' })).toBeInTheDocument();
    expect(screen.queryByText('To ostatni rozdział kursu.')).not.toBeInTheDocument();
  });

  it('on the last chapter shows the notice and a way back', () => {
    renderReader({ position: position({ next: null, isLast: true, percent: 100, position: 6 }) });
    expect(screen.getByText('To ostatni rozdział kursu.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do kursu' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1'
    );
  });
});

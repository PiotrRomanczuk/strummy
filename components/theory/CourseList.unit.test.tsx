import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { CourseList } from './CourseList';
import type { TheoryCourse } from './theory.types';

const course = (over: Partial<TheoryCourse>): TheoryCourse => ({
  id: 'c-1',
  title: 'Podstawy teorii muzyki',
  description: 'Nuty, rytm i pierwsze akordy.',
  cover_image_url: null,
  level: 'beginner',
  is_published: true,
  is_starter: false,
  lesson_count: 6,
  sort_order: 0,
  created_at: '2026-12-01',
  ...over,
});

describe('CourseList (pl)', () => {
  it('shows level once, chapter count and the description on a card', () => {
    renderPolish(<CourseList courses={[course({})]} isStaff={false} />);
    expect(screen.getAllByText('Początkujący')).toHaveLength(1);
    expect(screen.getByText('6 rozdziałów')).toBeInTheDocument();
    expect(screen.getByText('Nuty, rytm i pierwsze akordy.')).toBeInTheDocument();
    expect(screen.queryByText('Szkic')).not.toBeInTheDocument();
  });

  it('shows how many students have the course only where the number is known', () => {
    const { rerender } = renderPolish(
      <CourseList courses={[course({ student_count: 3 })]} isStaff />
    );
    expect(screen.getByText('6 rozdziałów · 3 uczniów')).toBeInTheDocument();
    rerender(<CourseList courses={[course({ student_count: 0 })]} isStaff />);
    expect(screen.getByText('6 rozdziałów · 0 uczniów')).toBeInTheDocument();
    rerender(<CourseList courses={[course({})]} isStaff />);
    expect(screen.getByText('6 rozdziałów')).toBeInTheDocument();
  });

  it('marks a draft in words with a dashed border and counts drafts for staff', () => {
    renderPolish(
      <CourseList
        courses={[
          course({}),
          course({ id: 'c-2', title: 'Skale', level: 'advanced', is_published: false }),
        ]}
        isStaff
      />
    );
    expect(screen.getByText('2 kursy · 1 szkic')).toBeInTheDocument();
    expect(screen.getByText('Szkic')).toBeInTheDocument();
    expect(screen.getByText('niewidoczny dla uczniów')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Skale/ })).toHaveClass('border-dashed');
    expect(screen.getByRole('link', { name: /Podstawy/ })).not.toHaveClass('border-dashed');
  });

  it('names the starter course for staff, not for a student', () => {
    const starter = [course({ is_starter: true })];
    const { unmount } = renderPolish(<CourseList courses={starter} isStaff />);
    expect(screen.getByText('Startowy')).toBeInTheDocument();
    unmount();
    renderPolish(<CourseList courses={starter} isStaff={false} />);
    expect(screen.queryByText('Startowy')).not.toBeInTheDocument();
  });

  it('offers "Nowy kurs" to staff only', () => {
    const { unmount } = renderPolish(<CourseList courses={[course({})]} isStaff />);
    expect(screen.getByRole('link', { name: 'Nowy kurs' })).toHaveAttribute(
      'href',
      '/dashboard/theory/new'
    );
    unmount();
    renderPolish(<CourseList courses={[course({})]} isStaff={false} />);
    expect(screen.queryByRole('link', { name: 'Nowy kurs' })).not.toBeInTheDocument();
  });

  it('explains an empty list differently for student and teacher', () => {
    const { unmount } = renderPolish(<CourseList courses={[]} isStaff={false} />);
    expect(
      screen.getByText(/Nauczyciel nie udostępnił Ci jeszcze żadnego kursu/)
    ).toBeInTheDocument();
    unmount();
    renderPolish(<CourseList courses={[]} isStaff />);
    expect(screen.getByText(/Utwórz swój pierwszy kurs/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Nowy kurs' }).length).toBeGreaterThan(0);
  });
});

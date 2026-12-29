import React from 'react';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { usePathname } from 'next/navigation';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { RoleFlags } from '../sidebar/sidebar.helpers';
import { MobileNav } from './MobileNav';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(() => '/dashboard'),
  useRouter: jest.fn(() => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() })),
}));

const mockUsePathname = usePathname as jest.Mock;

const TEACHER: RoleFlags = { isAdmin: false, isTeacher: true, isStudent: false };
const STUDENT: RoleFlags = { isAdmin: false, isTeacher: false, isStudent: true };

function renderNav(roles: RoleFlags, canCreateLesson = false) {
  return renderWithIntl(
    <MobileNav
      roles={roles}
      email="a@b.c"
      fullName="Ada"
      roleLabel="Role"
      canCreateLesson={canCreateLesson}
    />
  );
}

describe('MobileNav', () => {
  beforeEach(() => mockUsePathname.mockReturnValue('/dashboard'));

  it('teacher bar: Dashboard, Lessons, Songs, Students + More', () => {
    renderNav(TEACHER);
    const bar = screen.getByTestId('mobile-nav');
    const labels = within(bar)
      .getAllByRole('link')
      .map((a) => a.getAttribute('data-nav-item'));
    expect(labels).toEqual(['Dashboard', 'Lessons', 'Songs', 'Students']);
    expect(within(bar).getByTestId('mobile-nav-more')).toHaveTextContent('More');
  });

  it('student bar: Dashboard, My Lessons, My Assignments, My Repertoire + More', () => {
    renderNav(STUDENT);
    const labels = within(screen.getByTestId('mobile-nav'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('data-nav-item'));
    expect(labels).toEqual(['Dashboard', 'My Lessons', 'My Assignments', 'My Repertoire']);
  });

  it('shows short labels that fit a phone slot (#3755)', () => {
    renderNav(STUDENT);
    const text = within(screen.getByTestId('mobile-nav'))
      .getAllByRole('link')
      .map((a) => a.textContent);
    expect(text).toEqual(['Home', 'Lessons', 'Homework', 'Repertoire']);
  });

  it('marks the active item from the path', () => {
    mockUsePathname.mockReturnValue('/dashboard/songs/9');
    renderNav(TEACHER);
    const active = within(screen.getByTestId('mobile-nav'))
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page');
    expect(active).toHaveLength(1);
    expect(active[0]).toHaveAttribute('data-nav-item', 'Songs');
  });

  it('"More" opens a sheet with the rest of the menu, no Theory, plus sign-out', async () => {
    renderNav(TEACHER);
    await userEvent.click(screen.getByTestId('mobile-nav-more'));
    const sheet = await screen.findByTestId('mobile-nav-more-sheet');
    const items = Array.from(sheet.querySelectorAll('[data-nav-item]')).map((el) =>
      el.getAttribute('data-nav-item')
    );
    expect(items).toEqual(expect.arrayContaining(['Calendar', 'Assignments']));
    expect(items).not.toContain('Theory');
    expect(items).not.toContain('Fretboard');
    expect(items).not.toContain('Lessons');
    expect(within(sheet).getByTestId('sidebar-signout')).toBeInTheDocument();
  });

  it('shows the floating new-lesson action only for staff on the home page', () => {
    renderNav(TEACHER, true);
    expect(screen.getByTestId('mobile-nav-fab')).toHaveAttribute('href', '/dashboard/lessons/new');
  });

  it('hides the floating action for students and on other pages', () => {
    renderNav(STUDENT, false);
    expect(screen.queryByTestId('mobile-nav-fab')).not.toBeInTheDocument();
  });

  it('steps aside on the song form, which pins its own Back / Next bar', () => {
    mockUsePathname.mockReturnValue('/dashboard/songs/new');
    renderNav(TEACHER, true);
    expect(screen.queryByTestId('mobile-nav')).not.toBeInTheDocument();
  });
});

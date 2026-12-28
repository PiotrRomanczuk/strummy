import { render, screen } from '@testing-library/react';

import type { UserListRow } from '@/lib/services/users-list-queries';
import { UsersListPhoneLine } from './UsersListRow.PhoneLine';

jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

const row = (over: Partial<UserListRow> = {}): UserListRow => ({
  id: 'u1',
  fullName: 'Ann Lee',
  email: 'ann@example.com',
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isShadow: false,
  isActive: true,
  inviteEmail: null,
  studentStatus: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  hasSignedIn: true,
  skillLevel: null,
  nextLessonAt: null,
  ...over,
});

describe('UsersListPhoneLine', () => {
  it.each(['none', 'invited', 'deactivated'] as const)(
    'says what is missing for an account in state %s',
    (state) => {
      render(<UsersListPhoneLine row={row()} state={state} locale="pl" fallback="x" />);
      expect(screen.getByText(`phoneLine.${state}`)).toBeInTheDocument();
    }
  );

  it('shows level · next lesson for an active student', () => {
    render(
      <UsersListPhoneLine
        row={row({ skillLevel: 'beginner', nextLessonAt: '2026-12-29T15:00:00Z' })}
        state="active"
        locale="pl"
        fallback="x"
      />
    );
    expect(screen.getByText('skillLevelBeginner · wt 16:00')).toBeInTheDocument();
  });

  it('falls back when an active person has neither level nor lesson', () => {
    render(<UsersListPhoneLine row={row()} state="active" locale="pl" fallback="Nauczyciel" />);
    expect(screen.getByText('Nauczyciel')).toBeInTheDocument();
  });
});

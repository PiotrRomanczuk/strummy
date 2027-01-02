import { fireEvent, render, screen } from '@testing-library/react';

import { PolishWrapper } from '@/lib/testing/intl-test-utils';
import { UserEditForm, type EditableUser } from './UserEditForm';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

const user: EditableUser = {
  id: 'u1',
  fullName: 'Anna Kowalska',
  email: 'anna@example.test',
  phone: null,
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isActive: true,
  studentStatus: 'active',
  studentEmail: null,
  skillLevel: 'beginner',
  instrument: 'Guitar',
  startDate: null,
  avatarColor: null,
  parentName: null,
  parentEmail: null,
  lessonDayOfWeek: 2,
  lessonTimeLocal: null,
  lessonDurationMinutes: 45,
  lessonRate: null,
  billingCycle: 'monthly',
  goals: null,
};

const renderForm = (over: Partial<EditableUser> = {}, canManageAccount = true) =>
  render(
    <PolishWrapper>
      <UserEditForm user={{ ...user, ...over }} canManageAccount={canManageAccount} />
    </PolishWrapper>
  );

beforeEach(() => jest.clearAllMocks());

describe('UserEditForm (design v2, 3a)', () => {
  it('shows the cards of the new-student form plus "Dostęp" for an admin', () => {
    renderForm();
    expect(screen.getByRole('heading', { level: 1, name: 'Edytuj: Anna Kowalska' })).toBeVisible();
    expect(screen.getByTestId('student-card-identity')).toBeInTheDocument();
    expect(screen.getByTestId('student-card-schedule')).toBeInTheDocument();
    expect(screen.getByTestId('user-edit-card-access')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('switch')).toBeInTheDocument();
  });

  it('gives someone without the student role only the name and "Dostęp"', () => {
    renderForm({ isStudent: false, isTeacher: true });
    expect(screen.getByTestId('user-edit-card-name')).toBeInTheDocument();
    expect(screen.queryByTestId('student-card-identity')).toBeNull();
    expect(screen.getByTestId('user-edit-card-access')).toBeInTheDocument();
  });

  it('shows a teacher no role checkboxes, no account switch and no rate', () => {
    renderForm({}, false);
    expect(screen.queryByTestId('lesson-rate-input')).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('does not send a save without a name', () => {
    renderForm({ fullName: '' });
    fireEvent.click(screen.getByTestId('user-edit-submit'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';

import { UserEditFormAccount } from './UserEditForm.Account';

jest.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: { name?: string }) =>
    values?.name ? `${key}:${values.name}` : key,
}));

// Radix Select needs these browser APIs, which jsdom lacks.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

const noop = () => undefined;
const baseProps = {
  name: 'Anna Kowalska',
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isActive: true,
  studentStatus: 'active' as const,
  onIsAdmin: noop,
  onIsTeacher: noop,
  onIsStudent: noop,
  onIsActive: noop,
};

describe('UserEditFormAccount (#1178)', () => {
  it('shows role toggles and the account switch to an admin', () => {
    render(<UserEditFormAccount {...baseProps} onStudentStatus={noop} />);
    expect(screen.getByText('accountRolesLabel')).toBeInTheDocument();
    expect(screen.getByText('accountActiveToggleLabel')).toBeInTheDocument();
  });

  it('asks before deactivating, names the person and only then switches the account off', () => {
    const onIsActive = jest.fn();
    render(<UserEditFormAccount {...baseProps} onIsActive={onIsActive} onStudentStatus={noop} />);

    fireEvent.click(screen.getByRole('switch'));
    expect(onIsActive).not.toHaveBeenCalled();
    expect(screen.getByText('accountDeactivateDialogTitle')).toBeInTheDocument();
    expect(
      screen.getByText('accountDeactivateDialogDescription:Anna Kowalska')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('accountDeactivateConfirmButton'));
    expect(onIsActive).toHaveBeenCalledWith(false);
  });

  it('keeps the account on when the dialog is cancelled', () => {
    const onIsActive = jest.fn();
    render(<UserEditFormAccount {...baseProps} onIsActive={onIsActive} onStudentStatus={noop} />);

    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByText('cancelButton'));
    expect(onIsActive).not.toHaveBeenCalled();
  });

  it('turns an inactive account on without a dialog', () => {
    const onIsActive = jest.fn();
    render(
      <UserEditFormAccount
        {...baseProps}
        isActive={false}
        onIsActive={onIsActive}
        onStudentStatus={noop}
      />
    );
    fireEvent.click(screen.getByRole('switch'));
    expect(onIsActive).toHaveBeenCalledWith(true);
    expect(screen.queryByText('accountDeactivateDialogTitle')).toBeNull();
  });

  it('gives a teacher only the student status, so they can archive', async () => {
    const onStudentStatus = jest.fn();
    render(
      <UserEditFormAccount
        {...baseProps}
        canManageAccount={false}
        onStudentStatus={onStudentStatus}
      />
    );
    expect(screen.queryByText('accountRolesLabel')).toBeNull();
    expect(screen.queryByText('accountActiveToggleLabel')).toBeNull();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByRole('switch')).toBeNull();

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: 'filterArchivedOption' }));
    expect(onStudentStatus).toHaveBeenCalledWith('archived');
  });

  it('names the role group, the status field and the account group (#1574)', () => {
    render(<UserEditFormAccount {...baseProps} onStudentStatus={noop} />);
    expect(screen.getByRole('group', { name: 'accountRolesLabel' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'accountStudentStatusLabel' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'accountLabel' })).toBeInTheDocument();
  });

  it('clicking the "Account" caption does not open the deactivation dialog', () => {
    render(<UserEditFormAccount {...baseProps} onStudentStatus={noop} />);
    fireEvent.click(screen.getByText('accountLabel'));
    expect(screen.queryByText('accountDeactivateDialogTitle')).not.toBeInTheDocument();
  });
});

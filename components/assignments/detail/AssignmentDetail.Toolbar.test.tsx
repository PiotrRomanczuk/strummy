import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AssignmentDetailToolbar } from './AssignmentDetail.Toolbar';

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: jest.fn() })),
}));
jest.mock('@/app/actions/assignment-status', () => ({
  updateAssignmentStatusAction: jest.fn(),
}));

const mockSaveTemplate = jest.fn();
jest.mock('@/app/actions/assignment-templates', () => ({
  saveAssignmentAsTemplate: (...args: unknown[]) => mockSaveTemplate(...args),
}));
/** Answers the running save. Everything that follows from it is on screen afterwards. */
let answerSave: (result: { templateId: string } | { error: string }) => Promise<void>;

const renderToolbar = () =>
  renderWithIntl(<AssignmentDetailToolbar assignmentId="a1" canManage canCancel history={[]} />);

const openMenuAndSave = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Save as template' }));
};

jest.setTimeout(45000);

describe('AssignmentDetailToolbar save as template', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSaveTemplate.mockImplementation(
      () => new Promise((resolve) => (answerSave = (result) => act(async () => resolve(result))))
    );
  });

  it('links to the new template after a successful save', async () => {
    renderToolbar();

    await openMenuAndSave();
    await answerSave({ templateId: 't9' });

    expect(screen.getByRole('link', { name: 'View template' })).toHaveAttribute(
      'href',
      '/dashboard/assignments/templates/t9'
    );
  });

  it('offers a retry after an error code and saves again', async () => {
    renderToolbar();

    await openMenuAndSave();
    await answerSave({ error: 'failed' });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(mockSaveTemplate).toHaveBeenCalledTimes(2);
    await answerSave({ templateId: 't9' });

    expect(screen.getByRole('link', { name: 'View template' })).toBeInTheDocument();
  });
});

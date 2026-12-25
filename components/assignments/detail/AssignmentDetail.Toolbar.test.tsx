import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AssignmentDetailToolbar } from './AssignmentDetail.Toolbar';

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: jest.fn() })),
}));
const mockUpdateStatus = jest.fn();
jest.mock('@/app/actions/assignment-status', () => ({
  updateAssignmentStatusAction: (...args: unknown[]) => mockUpdateStatus(...args),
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

describe('AssignmentDetailToolbar cancel', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['is refused', () => Promise.resolve({ error: 'invalid_transition' }), /isn.t possible/i],
    [
      'never reaches the server',
      () => Promise.reject(new Error('Failed to fetch')),
      'Saving failed. Please try again.',
    ],
  ])('says so when the cancel %s', async (_what, answer, message) => {
    mockUpdateStatus.mockImplementation(answer);
    renderToolbar();

    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Cancel assignment' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, cancel' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(mockUpdateStatus).toHaveBeenCalledWith('a1', 'cancelled');
  });
});

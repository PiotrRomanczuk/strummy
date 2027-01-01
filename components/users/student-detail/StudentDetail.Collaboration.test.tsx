import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { StudentCollaborationCard } from './StudentDetail.Collaboration';

const mockEnd = jest.fn();
jest.mock('@/app/actions/teacher-student-links', () => ({
  endCollaboration: (...args: unknown[]) => mockEnd(...args),
}));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));

beforeEach(() => jest.clearAllMocks());

describe('StudentCollaborationCard', () => {
  it('asks for confirmation before ending', () => {
    render(<StudentCollaborationCard studentId="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'collaborationEndButton' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('collaborationConfirmPrompt');
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('closes the dialog without ending on cancel', () => {
    render(<StudentCollaborationCard studentId="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'collaborationEndButton' }));
    fireEvent.click(screen.getByRole('button', { name: 'cancelButton' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mockEnd).not.toHaveBeenCalled();
  });

  it('ends the collaboration and goes back to the list', async () => {
    mockEnd.mockResolvedValue({});
    render(<StudentCollaborationCard studentId="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'collaborationEndButton' }));
    fireEvent.click(screen.getByRole('button', { name: 'collaborationConfirmButton' }));
    await waitFor(() => expect(mockEnd).toHaveBeenCalledWith({ studentId: 's1' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users'));
  });

  it('shows an error and stays when the server refuses', async () => {
    mockEnd.mockResolvedValue({ error: 'Forbidden' });
    render(<StudentCollaborationCard studentId="s1" />);
    fireEvent.click(screen.getByRole('button', { name: 'collaborationEndButton' }));
    fireEvent.click(screen.getByRole('button', { name: 'collaborationConfirmButton' }));
    expect(await screen.findByText('collaborationErrorFallback')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

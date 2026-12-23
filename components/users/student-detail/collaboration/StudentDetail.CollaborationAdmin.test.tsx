import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { StudentCollaborations } from '@/lib/services/teacher-student-assign';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { StudentCollaborationAdmin } from './StudentDetail.CollaborationAdmin';

const mockAssign = jest.fn();
const mockEnd = jest.fn();
jest.mock('@/app/actions/teacher-student-links', () => ({
  assignStudentToTeacher: (...args: unknown[]) => mockAssign(...args),
  endCollaboration: (...args: unknown[]) => mockEnd(...args),
}));
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

const collaborations: StudentCollaborations = {
  links: [
    {
      id: 'l1',
      teacherId: 't1',
      teacherName: 'Anna Nowak',
      createdAt: '2026-12-01T10:00:00Z',
      endedAt: null,
    },
    {
      id: 'l0',
      teacherId: 't2',
      teacherName: 'Jan Kowal',
      createdAt: '2026-09-01T10:00:00Z',
      endedAt: '2026-11-01T10:00:00Z',
    },
  ],
  teachers: [
    { id: 't1', name: 'Anna Nowak' },
    { id: 't2', name: 'Jan Kowal' },
  ],
};

const renderCard = () =>
  renderPolish(<StudentCollaborationAdmin studentId="s1" collaborations={collaborations} />);

// Radix Select needs these browser APIs, which jsdom lacks.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => jest.clearAllMocks());

describe('StudentCollaborationAdmin', () => {
  it('lists every collaboration with its state, and End only on the active one', () => {
    renderCard();
    expect(screen.getByText('Aktywna')).toBeInTheDocument();
    expect(screen.getByText('Zakończona')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Zakończ współpracę/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Zakończ współpracę: Anna Nowak' })).toBeEnabled();
  });

  it('offers only teachers without an active link and assigns the chosen one', async () => {
    mockAssign.mockResolvedValue({ status: 'assigned' });
    renderCard();
    const assign = screen.getByRole('button', { name: 'Przypisz' });
    expect(assign).toBeDisabled();

    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Nauczyciel do przypisania' }), {
      key: 'ArrowDown',
    });
    expect(screen.queryByRole('option', { name: 'Anna Nowak' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('option', { name: 'Jan Kowal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Przypisz' }));

    await waitFor(() =>
      expect(mockAssign).toHaveBeenCalledWith({ studentId: 's1', teacherId: 't2' })
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Nauczyciel przypisany.');
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('shows the refusal and does not refresh', async () => {
    mockAssign.mockResolvedValue({ error: 'The chosen person is not an active teacher' });
    renderCard();
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: 'Jan Kowal' }));
    fireEvent.click(screen.getByRole('button', { name: 'Przypisz' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Wybrana osoba nie jest aktywnym nauczycielem.'
    );
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("asks before ending, then ends that teacher's collaboration", async () => {
    mockEnd.mockResolvedValue({});
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Zakończ współpracę: Anna Nowak' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Anna Nowak');
    expect(mockEnd).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Tak, zakończ' }));
    await waitFor(() => expect(mockEnd).toHaveBeenCalledWith({ studentId: 's1', teacherId: 't1' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Współpraca zakończona.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('treats an already ended collaboration as done', async () => {
    mockEnd.mockResolvedValue({ error: 'No active collaboration with this student' });
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: 'Zakończ współpracę: Anna Nowak' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tak, zakończ' }));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

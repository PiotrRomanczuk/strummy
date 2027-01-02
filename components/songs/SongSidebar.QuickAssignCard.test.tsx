import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';

import { assignSongToStudentsAction } from '@/app/actions/repertoire';
import { QuickAssignCard } from './SongSidebar.QuickAssignCard';

jest.mock('@/app/actions/repertoire', () => ({ assignSongToStudentsAction: jest.fn() }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('@/components/assignments/list/QuickAssign.Fields', () => ({
  QaStudents: ({ onAdd }: { onAdd: (id: string) => void }) => (
    <button type="button" onClick={() => onAdd('student-1')}>
      pick
    </button>
  ),
}));

describe('QuickAssignCard', () => {
  it('unlocks, keeps the goal and says so when the connection is lost', async () => {
    jest.mocked(assignSongToStudentsAction).mockRejectedValue(new TypeError('Failed to fetch'));
    render(<QuickAssignCard songId="song-1" students={[{ id: 'student-1' } as never]} />);

    fireEvent.click(screen.getByText('pick'));
    fireEvent.change(screen.getByTestId('quick-assign-goal'), { target: { value: 'Refrain' } });
    fireEvent.click(screen.getByTestId('quick-assign-submit'));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('quickAssignError'));
    expect(screen.getByTestId('quick-assign-submit')).toBeEnabled();
    expect(screen.getByTestId('quick-assign-goal')).toHaveValue('Refrain');
  });
});

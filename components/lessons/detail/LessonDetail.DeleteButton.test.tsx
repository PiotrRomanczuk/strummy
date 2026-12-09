/** Delete dialog: a failed delete stays visible in the dialog (not only in a title). */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { LessonDeleteButton } from './LessonDetail.DeleteButton';

const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: jest.fn() }) }));

const openDialog = () => {
  renderPolish(<LessonDeleteButton lessonId="l1" />);
  fireEvent.click(screen.getByRole('button', { name: 'Usuń lekcję' }));
};

afterEach(() => jest.restoreAllMocks());

describe('LessonDeleteButton', () => {
  it('shows "Nie udało się usunąć lekcji." in the dialog and stays open', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
    openDialog();
    expect(screen.getByText('Usunąć tę lekcję?')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Usuń lekcję' }).at(-1) as HTMLElement);
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się usunąć lekcji.');
    expect(screen.getByText('Usunąć tę lekcję?')).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it('goes to the list after a successful delete', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as unknown as typeof fetch;
    openDialog();
    fireEvent.click(screen.getAllByRole('button', { name: 'Usuń lekcję' }).at(-1) as HTMLElement);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/lessons'));
  });
});

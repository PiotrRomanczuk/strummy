import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';

import plMessages from '@/messages/pl.json';
import { createTask, deleteTask, updateTask, type TaskRow } from '@/app/actions/tasks';
import { TaskBoard } from './TaskBoard';

jest.mock('sonner', () => ({ toast: { error: jest.fn() } }));
jest.mock('@/app/actions/tasks', () => ({
  createTask: jest.fn(),
  updateTask: jest.fn(),
  deleteTask: jest.fn(),
}));

const row = (id: string, title: string, status: TaskRow['status'] = 'OPEN') =>
  ({ id, title, status, priority: 'MEDIUM' }) as TaskRow;

function renderBoard(tasks: TaskRow[]) {
  return render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <TaskBoard initialTasks={tasks} />
    </NextIntlClientProvider>
  );
}

// Radix Select needs these pointer/scroll APIs, which jsdom lacks.
beforeAll(() => {
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.setPointerCapture = () => undefined;
  window.HTMLElement.prototype.releasePointerCapture = () => undefined;
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
});

async function pickStatus(title: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: `Status sprawy: ${title}` }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

beforeEach(() => jest.clearAllMocks());

describe('TaskBoard', () => {
  it('renders the page title through the shared header', () => {
    renderBoard([]);
    expect(screen.getByRole('heading', { level: 1, name: 'Moje sprawy' })).toBeInTheDocument();
  });

  it('adds a task in place and closes the form', async () => {
    jest.mocked(createTask).mockResolvedValue({ task: row('n1', 'Zamówić struny') });
    renderBoard([]);

    fireEvent.click(screen.getByRole('button', { name: 'Nowa sprawa' }));
    fireEvent.change(screen.getByLabelText('Tytuł sprawy'), {
      target: { value: ' Zamówić struny ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj' }));

    expect(await screen.findByText('Zamówić struny')).toBeInTheDocument();
    expect(createTask).toHaveBeenCalledWith({
      title: 'Zamówić struny',
      status: 'OPEN',
      priority: 'MEDIUM',
    });
    expect(screen.queryByLabelText('Tytuł sprawy')).not.toBeInTheDocument();
  });

  it('keeps the form and shows the message when creating fails', async () => {
    jest.mocked(createTask).mockResolvedValue({ error: 'demo' });
    renderBoard([]);

    fireEvent.click(screen.getByRole('button', { name: 'Nowa sprawa' }));
    fireEvent.change(screen.getByLabelText('Tytuł sprawy'), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dodaj' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Konto demo nie może zmieniać spraw.')
    );
    expect(screen.getByLabelText('Tytuł sprawy')).toHaveValue('X');
  });

  it('moves a task to another column at once and keeps it when saved', async () => {
    jest.mocked(updateTask).mockResolvedValue({ task: row('a', 'Plan', 'IN_PROGRESS') });
    renderBoard([row('a', 'Plan')]);

    await pickStatus('Plan', 'W toku');

    const column = screen.getByRole('region', { name: 'W toku' });
    expect(within(column).getByText('Plan')).toBeInTheDocument();
    await waitFor(() => expect(updateTask).toHaveBeenCalledWith('a', { status: 'IN_PROGRESS' }));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('rolls the status back and explains when the change is refused', async () => {
    jest.mocked(updateTask).mockResolvedValue({ error: 'failed' });
    renderBoard([row('a', 'Plan')]);

    await pickStatus('Plan', 'Zrobione');

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Nie udało się zapisać zmiany. Spróbuj ponownie.')
    );
    const column = screen.getByRole('region', { name: 'Do zrobienia' });
    expect(within(column).getByText('Plan')).toBeInTheDocument();
  });

  it('deletes at once and brings the task back when refused', async () => {
    jest.mocked(deleteTask).mockResolvedValue({ error: 'not_found' });
    renderBoard([row('a', 'Plan')]);

    fireEvent.click(screen.getByRole('button', { name: 'Usuń sprawę: Plan' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Nie ma już tej sprawy. Odśwież stronę.')
    );
    expect(screen.getByText('Plan')).toBeInTheDocument();
  });

  it('removes a deleted task', async () => {
    jest.mocked(deleteTask).mockResolvedValue({ deletedId: 'a' });
    renderBoard([row('a', 'Plan')]);

    fireEvent.click(screen.getByRole('button', { name: 'Usuń sprawę: Plan' }));

    await waitFor(() => expect(screen.queryByText('Plan')).not.toBeInTheDocument());
    expect(toast.error).not.toHaveBeenCalled();
  });
});

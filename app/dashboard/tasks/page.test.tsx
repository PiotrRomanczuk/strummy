/** Personal task board page: signed-in users only. */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import TasksPage from './page';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getTasks } from '@/app/actions/tasks';

jest.mock('next/navigation', () => ({
  redirect: jest.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/app/actions/tasks', () => ({ getTasks: jest.fn() }));
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: 'theme-strummy' }));
jest.mock('./TaskBoard', () => ({
  TaskBoard: ({ initialTasks }: { initialTasks: unknown[] }) => (
    <div data-testid="board">{initialTasks.length}</div>
  ),
}));

type Session = Awaited<ReturnType<typeof getUserWithRolesSSR>>;

beforeEach(() => jest.clearAllMocks());

describe('TasksPage', () => {
  it('sends an anonymous visitor to sign-in without reading tasks', async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({ user: null } as Session);
    await expect(TasksPage()).rejects.toThrow('redirect:/sign-in?redirect=/dashboard/tasks');
    expect(getTasks).not.toHaveBeenCalled();
  });

  it("renders the signed-in user's tasks", async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({ user: { id: 'u1' } } as Session);
    jest.mocked(getTasks).mockResolvedValue([{ id: 't1' }] as never);
    render(await TasksPage());
    expect(screen.getByTestId('board')).toHaveTextContent('1');
    expect(screen.getByRole('heading', { level: 1, name: 'My tasks' })).toBeInTheDocument();
  });
});

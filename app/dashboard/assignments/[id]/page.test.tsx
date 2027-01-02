/** The assignment page: who is sent away, who may manage or act, and who gets the history. */
import { render, screen } from '@testing-library/react';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import {
  getAssignmentDetail,
  getAssignmentHistory,
} from '@/lib/services/assignment-detail-queries';

import AssignmentDetailPage from './page';

// Both end the request in Next.js, so nothing after them may run.
jest.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  notFound: () => {
    throw new Error('notFound');
  },
}));

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

jest.mock('@/lib/services/assignment-detail-queries', () => ({
  getAssignmentDetail: jest.fn(),
  getAssignmentHistory: jest.fn(),
}));

jest.mock('@/components/assignments/detail/AssignmentDetail', () => ({
  AssignmentDetail: (props: {
    assignment: { title: string };
    canManage: boolean;
    canAct: boolean;
    history: { label: string }[];
  }) => (
    <dl>
      <dd data-testid="assignment-title">{props.assignment.title}</dd>
      <dd data-testid="can-manage">{String(props.canManage)}</dd>
      <dd data-testid="can-act">{String(props.canAct)}</dd>
      <dd data-testid="history">{props.history.map((entry) => entry.label).join()}</dd>
    </dl>
  ),
}));

/**
 * The account's auth id matches no profile id here: `teacherId` and `studentId`
 * are profile ids, so the page has to compare them with `profileId`.
 */
const AUTH_ID = 'auth-uid-not-a-profile-id';

const assignment = {
  id: '123',
  title: 'Test Assignment',
  teacherId: 'teacher-1',
  studentId: 'student-1',
} as unknown as NonNullable<Awaited<ReturnType<typeof getAssignmentDetail>>>;

type Viewer = Partial<Record<'isAdmin' | 'isTeacher' | 'isStudent', boolean>>;

const signedIn = (profileId: string, roles: Viewer) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: AUTH_ID },
    profileId,
    isAdmin: false,
    isTeacher: false,
    isStudent: false,
    ...roles,
  } as unknown as Awaited<ReturnType<typeof getUserWithRolesSSR>>);

const page = (id = '123') => AssignmentDetailPage({ params: Promise.resolve({ id }) });
const shown = (testId: string) => screen.getByTestId(testId).textContent;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAssignmentDetail).mockResolvedValue(assignment);
  jest
    .mocked(getAssignmentHistory)
    .mockResolvedValue([{ id: 'h1', changeType: 'created', label: 'Created', changedAt: '' }]);
});

describe('AssignmentDetailPage', () => {
  it('sends a signed-out visitor to sign in, before reading the assignment', async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({
      user: null,
    } as unknown as Awaited<ReturnType<typeof getUserWithRolesSSR>>);

    await expect(page()).rejects.toThrow('redirect:/sign-in?redirect=/dashboard/assignments/123');
    expect(getAssignmentDetail).not.toHaveBeenCalled();
  });

  it('answers "not found" for an assignment the viewer gets no row for', async () => {
    signedIn('admin-1', { isAdmin: true });
    jest.mocked(getAssignmentDetail).mockResolvedValue(null);

    await expect(page('nonexistent')).rejects.toThrow('notFound');
    expect(getAssignmentDetail).toHaveBeenCalledWith('nonexistent');
    expect(getAssignmentHistory).not.toHaveBeenCalled();
  });

  it.each([
    ['an admin', 'admin-1', { isAdmin: true }],
    ['the teacher who gave it', 'teacher-1', { isTeacher: true }],
  ])('%s may manage and act, and gets the history', async (_who, profileId, roles) => {
    signedIn(profileId, roles);
    render(await page());

    expect(shown('assignment-title')).toBe('Test Assignment');
    expect(shown('can-manage')).toBe('true');
    expect(shown('can-act')).toBe('true');
    expect(getAssignmentHistory).toHaveBeenCalledWith('123');
    expect(shown('history')).toBe('Created');
  });

  it.each([
    ['its own student: may act only', 'student-1', { isStudent: true }, 'true'],
    ['another student: may do neither', 'student-2', { isStudent: true }, 'false'],
    ['another teacher: may do neither', 'teacher-2', { isTeacher: true }, 'false'],
  ])('%s, and no history is read', async (_who, profileId, roles, canAct) => {
    signedIn(profileId, roles);
    render(await page());

    expect(shown('can-manage')).toBe('false');
    expect(shown('can-act')).toBe(canAct);
    expect(getAssignmentHistory).not.toHaveBeenCalled();
    expect(shown('history')).toBe('');
  });
});

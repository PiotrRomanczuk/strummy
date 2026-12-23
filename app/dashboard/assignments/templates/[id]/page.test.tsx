/** Template edit page: only the owner (or an admin) gets the form. */
import EditAssignmentTemplatePage from './page';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getAssignmentTemplate } from '@/lib/services/assignment-template-queries';

jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('notFound');
  }),
  redirect: jest.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/assignment-template-queries', () => ({
  getAssignmentTemplate: jest.fn(),
}));
jest.mock('@/lib/services/lesson-form-data', () => ({ getSongOptions: async () => [] }));
jest.mock('@/components/assignments/templates/TemplateEdit', () => ({
  TemplateEdit: () => null,
}));

type Session = Awaited<ReturnType<typeof getUserWithRolesSSR>>;
type Template = NonNullable<Awaited<ReturnType<typeof getAssignmentTemplate>>>;

const template: Template = {
  id: 't1',
  title: 'Scale week',
  description: null,
  checklist: [],
  updatedAt: '2026-12-09T00:00:00Z',
  teacherId: 'owner',
};
const params = Promise.resolve({ id: 't1' });
const session = (profileId: string, isAdmin = false) =>
  ({ user: { id: 'u' }, profileId, isAdmin, isTeacher: !isAdmin }) as Session;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getAssignmentTemplate).mockResolvedValue(template);
});

describe('EditAssignmentTemplatePage', () => {
  it('sends an anonymous visitor to sign-in', async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({ user: null } as Session);
    await expect(EditAssignmentTemplatePage({ params })).rejects.toThrow(
      'redirect:/sign-in?redirect=/dashboard/assignments/templates/t1'
    );
  });

  it('sends a student back to the assignments list', async () => {
    jest
      .mocked(getUserWithRolesSSR)
      .mockResolvedValue({ ...session('s'), isTeacher: false } as Session);
    await expect(EditAssignmentTemplatePage({ params })).rejects.toThrow(
      'redirect:/dashboard/assignments'
    );
  });

  it("shows not-found for another teacher's template", async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue(session('someone-else'));
    await expect(EditAssignmentTemplatePage({ params })).rejects.toThrow('notFound');
  });

  it('shows not-found for a missing template', async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue(session('owner'));
    jest.mocked(getAssignmentTemplate).mockResolvedValue(null);
    await expect(EditAssignmentTemplatePage({ params })).rejects.toThrow('notFound');
  });

  it('renders the form for the owner and for an admin', async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue(session('owner'));
    await expect(EditAssignmentTemplatePage({ params })).resolves.toBeTruthy();
    jest.mocked(getUserWithRolesSSR).mockResolvedValue(session('admin', true));
    await expect(EditAssignmentTemplatePage({ params })).resolves.toBeTruthy();
  });
});

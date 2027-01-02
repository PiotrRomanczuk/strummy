/** The AI tools page: a teacher gets both tools, filled with the students they may pick. */
import { render, screen } from '@testing-library/react';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getStudentOptions } from '@/lib/services/lesson-form-data';

import AIAssistantPage from './page';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/lesson-form-data', () => ({ getStudentOptions: jest.fn() }));
jest.mock('@/lib/services/admin-dashboard-queries', () => ({}));
jest.mock('@/components/ai/AIPageHeader', () => ({ AIPageHeader: () => null }));

type Students = { students: { id: string; full_name: string }[] };
const mockTool = (name: string, { students }: Students) => (
  <section aria-label={name}>{students.map((s) => `${s.id} ${s.full_name}`).join()}</section>
);
jest.mock('@/components/dashboard/admin/StudentProgressInsights', () => ({
  StudentProgressInsights: (props: Students) => mockTool('progress', props),
}));
jest.mock('@/components/dashboard/admin/EmailDraftGenerator', () => ({
  EmailDraftGenerator: (props: Students) => mockTool('email', props),
}));

describe('AIAssistantPage', () => {
  it('gives a teacher both tools with the students they may pick', async () => {
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({
      user: { id: 'auth-1' },
      profileId: 'teacher-1',
      isAdmin: false,
      isTeacher: true,
    } as unknown as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
    jest
      .mocked(getStudentOptions)
      .mockResolvedValue([{ id: 's1', name: 'Emma Stone', email: null }]);

    render(await AIAssistantPage());

    expect(getStudentOptions).toHaveBeenCalledWith('teacher-1', false);
    expect(screen.getByRole('region', { name: 'progress' })).toHaveTextContent('s1 Emma Stone');
    expect(screen.getByRole('region', { name: 'email' })).toHaveTextContent('s1 Emma Stone');
  });
});

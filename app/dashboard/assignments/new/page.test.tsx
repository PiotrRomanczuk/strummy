/** The new assignment page reads the templates only when the form offers them. */
import { getAssignmentTemplates } from '@/lib/services/assignment-template-queries';

import NewAssignmentPage from './page';

const mockFlags = { extras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: '' }));
jest.mock('@/components/assignments/create/AssignmentCreate', () => ({
  AssignmentCreate: () => null,
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => ({
    user: { id: 'u1' },
    profileId: 'p1',
    isAdmin: false,
    isTeacher: true,
  }),
}));
jest.mock('@/lib/services/lesson-form-data', () => ({
  getSongOptions: async () => [],
  getStudentOptions: async () => [],
}));
jest.mock('@/lib/services/assignment-template-queries', () => ({
  getAssignmentTemplates: jest.fn(async () => []),
}));

it.each([
  [false, 0],
  [true, 1],
])('extras %s: %i template queries', async (isOn, times) => {
  mockFlags.extras = isOn;
  jest.mocked(getAssignmentTemplates).mockClear();
  await NewAssignmentPage({ searchParams: Promise.resolve({}) });
  expect(getAssignmentTemplates).toHaveBeenCalledTimes(times);
});

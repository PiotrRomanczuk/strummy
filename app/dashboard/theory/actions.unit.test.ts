/**
 * Who may call the actions that write a theory course, and what a refusal says.
 * What the database lets through, and how
 * its errors are told, is in actions.rls.test.ts.
 */
import {
  createTheoryCourse,
  createTheoryLesson,
  deleteTheoryCourse,
  deleteTheoryLesson,
  grantCourseAccess,
  revokeCourseAccess,
  updateTheoryCourse,
  updateTheoryLesson,
} from './actions';

const mockCaller = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockCaller() }));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
// The Supabase client starts by reading the session cookie.
const mockCookies = jest.fn(() => {
  throw new Error('the action went on to the database');
});
jest.mock('next/headers', () => ({ cookies: () => mockCookies() }));

const ID = '3f0a5c1e-8d5b-4a53-9a55-0d8f3a1c7e21';
const course = { title: 'Rytm' };
const caller = (roles: Record<string, boolean>) => ({
  user: { id: 'account' },
  profileId: 'profile',
  isAdmin: false,
  isTeacher: false,
  isStudent: false,
  isDevelopment: false,
  ...roles,
});

/** Every write, with one id replaced when the test gives one. */
const writes: Array<[string, (id?: string) => Promise<unknown>]> = [
  ['updateTheoryCourse', (id = ID) => updateTheoryCourse(id, course)],
  ['deleteTheoryCourse', (id = ID) => deleteTheoryCourse(id)],
  ['createTheoryLesson', (id = ID) => createTheoryLesson(id, course)],
  ['updateTheoryLesson', (id = ID) => updateTheoryLesson(id, ID, course)],
  ['deleteTheoryLesson', (id = ID) => deleteTheoryLesson(id, ID)],
  ['grantCourseAccess', (id = ID) => grantCourseAccess(ID, [id])],
  ['revokeCourseAccess', (id = ID) => revokeCourseAccess(ID, id)],
];
const allWrites: typeof writes = [
  ['createTheoryCourse', () => createTheoryCourse(course)],
  ...writes,
];

beforeEach(() => jest.clearAllMocks());

describe.each(allWrites)('%s', (_name, write) => {
  it.each([
    ['a student', caller({ isStudent: true })],
    ['a demo teacher', caller({ isTeacher: true, isDevelopment: true })],
    ['nobody signed in', { ...caller({}), user: null, profileId: null }],
  ])('refuses %s before the database', async (_who, who) => {
    mockCaller.mockResolvedValue(who);
    expect(await write()).toEqual({ success: false, error: 'forbidden' });
    expect(mockCookies).not.toHaveBeenCalled();
  });
});

describe('what a teacher is told', () => {
  beforeEach(() => mockCaller.mockResolvedValue(caller({ isTeacher: true })));

  it.each(writes)('%s: a malformed id is a validation error', async (_name, write) => {
    expect(await write('not-an-id')).toEqual({ success: false, error: 'validation' });
    expect(mockCookies).not.toHaveBeenCalled();
  });

  it('bad input is a validation error, without the text of the schema', async () => {
    const invalid = { success: false, error: 'validation' };
    expect(await createTheoryCourse({ title: '' })).toEqual(invalid);
    expect(await updateTheoryCourse(ID, { title: '' })).toEqual(invalid);
    expect(await createTheoryLesson(ID, { title: '' })).toEqual(invalid);
    expect(await updateTheoryLesson(ID, ID, { title: '' })).toEqual(invalid);
    expect(await grantCourseAccess(ID, [])).toEqual(invalid);
  });

  it('a well-formed call goes on to the database', async () => {
    await expect(deleteTheoryCourse(ID)).rejects.toThrow('went on to the database');
  });
});

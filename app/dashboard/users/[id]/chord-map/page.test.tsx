/**
 * A teacher's chord map of one student (#2085): another teacher's student is
 * a 404 before any of the student's data is read, not left to RLS alone.
 */
import { notFound } from 'next/navigation';

import { canReadStudent } from '@/lib/access/student-card-access';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { getKnownShapes } from '@/lib/services/chord-map-queries';
import { getStudentProfile } from '@/lib/services/student-detail-queries';

import StudentChordMapPage from './page';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('@/components/chord-map', () => ({ ChordMap: () => null }));
jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  redirect: jest.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  }),
}));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn(async () => ({})) }));
jest.mock('@/lib/access/student-card-access', () => ({ canReadStudent: jest.fn() }));
jest.mock('@/lib/services/chord-map-queries', () => ({
  getChordMapCatalogue: jest.fn(async () => []),
  getKnownShapes: jest.fn(async () => ({ shapes: [], songCount: 0 })),
}));
jest.mock('@/lib/services/student-detail-queries', () => ({
  getStudentProfile: jest.fn(async () => ({ fullName: 'Ann', email: null })),
}));

const STUDENT = '6f0b5c1e-2d4a-4b8e-9c3f-1a2b3c4d5e6f';
const open = () => StudentChordMapPage({ params: Promise.resolve({ id: STUDENT }) });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'auth-t' },
    profileId: 'teacher-a',
    isAdmin: false,
    isTeacher: true,
  } as unknown as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
});

it("is a 404 for another teacher's student, before any read", async () => {
  jest.mocked(canReadStudent).mockResolvedValue(false);

  await expect(open()).rejects.toThrow('NEXT_NOT_FOUND');
  expect(notFound).toHaveBeenCalled();
  expect(canReadStudent).toHaveBeenCalledWith(
    expect.anything(),
    { profileId: 'teacher-a', isAdmin: false, isTeacher: true },
    STUDENT
  );
  expect(getStudentProfile).not.toHaveBeenCalled();
  expect(getKnownShapes).not.toHaveBeenCalled();
});

it("renders for the student's own teacher", async () => {
  jest.mocked(canReadStudent).mockResolvedValue(true);

  await expect(open()).resolves.toBeTruthy();
  expect(getKnownShapes).toHaveBeenCalledWith(STUDENT);
});

/**
 * @jest-environment node
 *
 * importCsvSongs writes lessons and repertoire for one student: only their own
 * teacher (or an admin) may, checked in the action (#2085).
 */
import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createClient } from '@/lib/supabase/server';

import { importCsvSongs } from './import-csv-songs';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/access/teacher-student-check', () => ({ canActOnStudent: jest.fn() }));

const STUDENT = '6f0b5c1e-2d4a-4b8e-9c3f-1a2b3c4d5e6f';
const input = {
  studentId: STUDENT,
  rows: [{ date: '', title: 'Wonderwall' }],
  repertoireOnly: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: 'auth-t' },
    profileId: 'teacher-a',
    isAdmin: false,
    isTeacher: true,
    isDevelopment: false,
  } as unknown as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
});

it("refuses another teacher's student without touching any table", async () => {
  const from = jest.fn();
  jest.mocked(createClient).mockResolvedValue({ from } as never);
  jest.mocked(canActOnStudent).mockResolvedValue(false);

  await expect(importCsvSongs(input)).resolves.toEqual({ success: false, error: 'Unauthorized' });
  expect(canActOnStudent).toHaveBeenCalledWith(
    expect.anything(),
    { profileId: 'teacher-a', isAdmin: false },
    STUDENT
  );
  expect(from).not.toHaveBeenCalled();
});

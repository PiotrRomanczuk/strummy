/**
 * @jest-environment node
 */

import { GET } from './route';
import { getLessonBrief } from '@/lib/services/lesson-brief';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import type { LessonBrief } from '@/schemas/LessonBriefSchema';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn(() => ({})) }));
jest.mock('@/lib/services/lesson-brief', () => ({ getLessonBrief: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }),
}));

let authedProfile: AuthedProfile | null = null;

jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: jest.fn(
    async (req: Request, handler: (authed: AuthedProfile, req: Request) => Promise<Response>) => {
      if (!authedProfile) {
        const { NextResponse } = await import('next/server');
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      return handler(authedProfile, req);
    }
  ),
}));

const profile = (roles: Partial<AuthedProfile['roles']>): AuthedProfile => ({
  user: { id: 'auth-1', email: 'x@test.com' } as AuthedProfile['user'],
  profileId: 'profile-1',
  roles: { isAdmin: false, isTeacher: false, isStudent: false, ...roles },
  flags: { isParent: false, isDevelopment: false },
});

const BRIEF: LessonBrief = {
  student: { id: 'student-1', name: 'Jan' },
  at: '2026-12-09T17:00:00.000Z',
  previous_lesson: null,
  open_assignments: [],
  practice: { since: '2026-11-25T17:00:00.000Z', sessions: 0, minutes: 0, songs: [] },
  song_progress: [],
  private_notes: null,
};

const get = (query: string) => GET(new Request(`http://localhost/api/lessons/brief?${query}`));
const mocked = getLessonBrief as jest.MockedFunction<typeof getLessonBrief>;

describe('GET /api/lessons/brief', () => {
  beforeEach(() => {
    authedProfile = null;
    mocked.mockReset();
  });

  it('401 without a session or API key', async () => {
    expect((await get('student_email=jan@example.pl')).status).toBe(401);
    expect(mocked).not.toHaveBeenCalled();
  });

  it('403 for a student', async () => {
    authedProfile = profile({ isStudent: true });
    expect((await get('student_email=jan@example.pl')).status).toBe(403);
    expect(mocked).not.toHaveBeenCalled();
  });

  it('400 for a bad email or time', async () => {
    authedProfile = profile({ isTeacher: true });
    expect((await get('student_email=nope')).status).toBe(400);
    expect((await get('student_email=jan@example.pl&at=yesterday')).status).toBe(400);
    expect(mocked).not.toHaveBeenCalled();
  });

  it('200 with the brief, scoped to the calling teacher', async () => {
    authedProfile = profile({ isTeacher: true });
    mocked.mockResolvedValue(BRIEF);
    const res = await get('student_email=Jan@Example.pl&at=2026-12-09T18:00:00%2B01:00');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ brief: BRIEF });
    expect(mocked).toHaveBeenCalledWith(
      {},
      {
        studentEmail: 'Jan@Example.pl',
        at: '2026-12-09T18:00:00+01:00',
        teacherProfileId: 'profile-1',
        isAdmin: false,
      }
    );
  });

  it('404 for an unknown student and for another teacher’s student alike', async () => {
    authedProfile = profile({ isTeacher: true });
    mocked.mockResolvedValueOnce({ error: 'student_not_found' });
    mocked.mockResolvedValueOnce({ error: 'not_your_student' });
    const unknown = await get('student_email=jan@example.pl');
    const foreign = await get('student_email=ola@example.pl');
    expect([unknown.status, foreign.status]).toEqual([404, 404]);
    expect(await unknown.json()).toEqual(await foreign.json());
  });

  it('500 when a read fails', async () => {
    authedProfile = profile({ isAdmin: true });
    mocked.mockRejectedValue(new Error('lesson-transcripts: brief: practice failed'));
    expect((await get('student_email=jan@example.pl')).status).toBe(500);
  });
});

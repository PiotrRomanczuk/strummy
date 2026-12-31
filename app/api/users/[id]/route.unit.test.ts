/**
 * @jest-environment node
 *
 * User API [id] Route Tests
 * Regression tests for STRUM-253: PUT must not clobber role flags
 * when the client sends a partial payload.
 */

import { DELETE, GET, PUT } from '@/app/api/users/[id]/route';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { PG_LAST_ACTIVE_ADMIN } from '@/lib/api/pg-error-codes';
import { LAST_ACTIVE_ADMIN } from '@/lib/auth/last-active-admin';

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn(),
}));

jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
  createLogger: () => ({ error: jest.fn(), info: jest.fn(), warn: jest.fn() }),
}));

const targetUserId = '00000000-0000-4000-8000-0000000000aa';

interface UpdateCall {
  payload: Record<string, unknown>;
}

function buildSupabaseMock(updateCalls: UpdateCall[]) {
  // Single returns the row after update
  const returnedRow = { id: targetUserId, full_name: 'Updated' };

  const builder = {
    select: jest.fn().mockReturnThis(),
    update: jest.fn((payload: Record<string, unknown>) => {
      updateCalls.push({ payload });
      return builder;
    }),
    eq: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: returnedRow, error: null }),
  };

  return {
    from: jest.fn().mockReturnValue(builder),
    // is_last_active_admin (lib/auth/last-active-admin.ts): someone else is one.
    rpc: jest.fn().mockResolvedValue({ data: false, error: null }),
  };
}

function makeRequest(body: Record<string, unknown>): Request {
  return new Request('http://localhost/api/users/' + targetUserId, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const paramsPromise = Promise.resolve({ id: targetUserId });

describe('PUT /api/users/[id] - partial payload (STRUM-253)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'admin-id' },
      isAdmin: true,
    });
  });

  it('does not include role flags when client omits them', async () => {
    const calls: UpdateCall[] = [];
    (createClient as jest.Mock).mockResolvedValue(buildSupabaseMock(calls));

    const res = await PUT(makeRequest({ full_name: 'New Name' }), {
      params: paramsPromise,
    });

    expect(res.status).toBe(200);
    expect(calls).toHaveLength(1);
    const payload = calls[0].payload;
    expect(payload).toHaveProperty('full_name', 'New Name');
    expect(payload).toHaveProperty('updated_at');
    expect(payload).not.toHaveProperty('is_admin');
    expect(payload).not.toHaveProperty('is_teacher');
    expect(payload).not.toHaveProperty('is_student');
    expect(payload).not.toHaveProperty('is_parent');
    expect(payload).not.toHaveProperty('is_active');
    expect(payload).not.toHaveProperty('parent_id');
    expect(payload).not.toHaveProperty('student_status');
  });

  it('includes student_status only when explicitly provided', async () => {
    const calls: UpdateCall[] = [];
    (createClient as jest.Mock).mockResolvedValue(buildSupabaseMock(calls));

    const res = await PUT(makeRequest({ studentStatus: 'archived' }), {
      params: paramsPromise,
    });

    expect(res.status).toBe(200);
    const payload = calls[0].payload;
    expect(payload).toHaveProperty('student_status', 'archived');
  });

  it('rejects an invalid student_status value', async () => {
    const calls: UpdateCall[] = [];
    (createClient as jest.Mock).mockResolvedValue(buildSupabaseMock(calls));

    const res = await PUT(makeRequest({ studentStatus: 'bogus' }), {
      params: paramsPromise,
    });

    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('includes role flags only when explicitly provided (incl. false)', async () => {
    const calls: UpdateCall[] = [];
    (createClient as jest.Mock).mockResolvedValue(buildSupabaseMock(calls));

    const res = await PUT(makeRequest({ isAdmin: false, isTeacher: true }), {
      params: paramsPromise,
    });

    expect(res.status).toBe(200);
    const payload = calls[0].payload;
    expect(payload).toHaveProperty('is_admin', false);
    expect(payload).toHaveProperty('is_teacher', true);
    expect(payload).not.toHaveProperty('is_student');
    expect(payload).not.toHaveProperty('full_name');
  });

  it('rejects empty payload (no updatable fields)', async () => {
    const calls: UpdateCall[] = [];
    (createClient as jest.Mock).mockResolvedValue(buildSupabaseMock(calls));

    const res = await PUT(makeRequest({}), { params: paramsPromise });

    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('derives full_name from firstName/lastName only when provided', async () => {
    const calls: UpdateCall[] = [];
    (createClient as jest.Mock).mockResolvedValue(buildSupabaseMock(calls));

    const res = await PUT(makeRequest({ firstName: 'Ada', lastName: 'Lovelace' }), {
      params: paramsPromise,
    });

    expect(res.status).toBe(200);
    expect(calls[0].payload).toHaveProperty('full_name', 'Ada Lovelace');
  });
});

describe('deactivating and reactivating a person (PUT isActive, DELETE)', () => {
  const authUserId = '00000000-0000-0000-0000-0000000000bb';
  const steps: string[] = [];
  const updateUserById = jest.fn();
  let updateError: { message: string; code?: string } | null;
  let activeAdmins: { id: string }[];

  function setAccount(account: { user_id: string | null; is_active: boolean } | null) {
    const builder = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: account, error: null }),
    };
    (createAdminClient as jest.Mock).mockReturnValue({
      from: jest.fn().mockReturnValue(builder),
      auth: { admin: { updateUserById } },
    });
  }

  const put = (body: Record<string, unknown>) => PUT(makeRequest(body), { params: paramsPromise });
  const remove = () =>
    DELETE(new Request('http://localhost/api/users/' + targetUserId, { method: 'DELETE' }), {
      params: paramsPromise,
    });

  beforeEach(() => {
    jest.clearAllMocks();
    steps.length = 0;
    updateError = null;
    activeAdmins = [{ id: 'admin-profile-id' }];
    setAccount({ user_id: authUserId, is_active: true });
    updateUserById.mockImplementation(async (_id: string, attrs: { ban_duration: string }) => {
      steps.push(attrs.ban_duration === 'none' ? 'unban' : 'ban');
      return { data: null, error: null };
    });
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'admin-id' },
      profileId: 'admin-profile-id',
      isAdmin: true,
    });
    // PUT ends in .select().single(), DELETE awaits .eq() directly.
    const outcome = () => ({ data: updateError ? null : { id: targetUserId }, error: updateError });
    // is_last_active_admin, as isOnlyActiveAdmin asks it (lib/auth/last-active-admin.ts).
    const rpc = async (_fn: string, args: { p_profile_id: string }) => ({
      data: activeAdmins.length === 1 && activeAdmins[0].id === args.p_profile_id,
      error: null,
    });
    const from = () => ({
      update: (payload: { is_active?: boolean }) => {
        steps.push(`profile:${payload.is_active}`);
        return {
          eq: () =>
            Object.assign(Promise.resolve(outcome()), {
              select: () => ({ single: async () => outcome() }),
            }),
        };
      },
    });
    (createClient as jest.Mock).mockResolvedValue({ from, rpc });
  });

  it.each([
    ['DELETE', remove],
    ['PUT isActive:false', () => put({ isActive: false })],
  ])('%s bans the sign-in account, not the profile id, before the profile', async (_n, call) => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).not.toHaveProperty('warning');
    expect(updateUserById).toHaveBeenCalledTimes(1);
    expect(updateUserById).toHaveBeenCalledWith(authUserId, { ban_duration: '876000h' });
    expect(steps).toEqual(['ban', 'profile:false']);
  });

  it.each([
    ['DELETE', remove],
    ['PUT isActive:false', () => put({ isActive: false })],
  ])('%s answers 500 and leaves the profile alone when the ban fails', async (_n, call) => {
    updateUserById.mockResolvedValue({ data: null, error: { message: 'secret auth detail' } });
    const res = await call();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
    expect(steps).toEqual([]);
  });

  it.each([
    ['DELETE', remove],
    ['PUT isActive:false', () => put({ isActive: false })],
  ])('%s lifts the ban again when the profile update fails', async (_n, call) => {
    updateError = { message: 'secret db detail' };
    const res = await call();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
    expect(steps).toEqual(['ban', 'profile:false', 'unban']);
  });

  it.each([
    ['DELETE', remove],
    ['PUT isActive:false', () => put({ isActive: false })],
    ['PUT isActive:true', () => put({ isActive: true })],
  ])('%s answers 404 for a profile that does not exist', async (_n, call) => {
    setAccount(null);
    const res = await call();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'User not found' });
    expect(steps).toEqual([]);
  });

  it('PUT without isActive answers 404 when the update matches no row', async () => {
    updateError = { code: 'PGRST116', message: 'no rows' };
    const res = await put({ full_name: 'Nobody' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'User not found' });
  });

  it('deactivates a shadow profile without calling the auth server', async () => {
    setAccount({ user_id: null, is_active: true });
    expect((await remove()).status).toBe(200);
    expect(updateUserById).not.toHaveBeenCalled();
    expect(steps).toEqual(['profile:false']);
  });

  it('lifts the ban of the sign-in account on reactivation', async () => {
    setAccount({ user_id: authUserId, is_active: false });
    expect((await put({ isActive: true })).status).toBe(200);
    expect(updateUserById).toHaveBeenCalledWith(authUserId, { ban_duration: 'none' });
    expect(steps).toEqual(['profile:true', 'unban']);
  });

  it('refuses an admin who deactivates their own profile (400)', async () => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'admin-id' },
      profileId: targetUserId,
      isAdmin: true,
    });
    for (const res of [await put({ isActive: false }), await remove()]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'You cannot deactivate your own account' });
    }
    expect(steps).toEqual([]);
  });

  describe('removing the admin role (#4053)', () => {
    const actOnOwnProfile = () =>
      (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
        user: { id: 'admin-id' },
        profileId: targetUserId,
        isAdmin: true,
      });

    it('refuses an admin who removes their own (400), also beside other fields', async () => {
      actOnOwnProfile();
      for (const body of [{ isAdmin: false }, { isAdmin: false, full_name: 'Me' }]) {
        const res = await put(body);
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ error: 'You cannot remove your own admin role' });
      }
      expect(steps).toEqual([]);
    });

    it('lets an admin edit the rest of their own profile', async () => {
      actOnOwnProfile();
      const res = await put({ full_name: 'Me', isAdmin: true, isTeacher: false });
      expect(res.status).toBe(200);
      expect(steps).toEqual(['profile:undefined']);
    });

    it("removes another person's", async () => {
      expect((await put({ isAdmin: false })).status).toBe(200);
      expect(steps).toEqual(['profile:undefined']);
    });
  });

  describe('a demo account (#4055)', () => {
    const demoWrites = process.env.DEMO_WRITES_ENABLED;
    const signInDemo = (roles: { isAdmin: boolean; isTeacher: boolean }) =>
      (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
        user: { id: 'demo-id' },
        profileId: 'demo-profile-id',
        isDevelopment: true,
        ...roles,
      });
    const admin = { isAdmin: true, isTeacher: false };
    const teacher = { isAdmin: false, isTeacher: true };

    beforeEach(() => {
      delete process.env.DEMO_WRITES_ENABLED;
    });
    afterEach(() => {
      if (demoWrites === undefined) delete process.env.DEMO_WRITES_ENABLED;
      else process.env.DEMO_WRITES_ENABLED = demoWrites;
    });

    it.each([
      ['PUT by an admin', admin, () => put({ isActive: false })],
      ['PUT by a teacher', teacher, () => put({ full_name: 'X' })],
      ['PUT with a body that would not parse', admin, () => put({ studentStatus: 'bogus' })],
      ['DELETE by an admin', admin, remove],
    ])('%s is refused (403) before any client is made', async (_n, roles, call) => {
      signInDemo(roles);
      const res = await call();
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({
        error: 'This action is not available on test accounts',
      });
      expect(createClient).not.toHaveBeenCalled();
      expect(createAdminClient).not.toHaveBeenCalled();
      expect(steps).toEqual([]);
    });

    it('may write with DEMO_WRITES_ENABLED=true', async () => {
      process.env.DEMO_WRITES_ENABLED = 'true';
      signInDemo(admin);
      expect((await remove()).status).toBe(200);
      expect(steps).toEqual(['ban', 'profile:false']);
    });

    it('without the role still gets the role refusal (403)', async () => {
      signInDemo(teacher);
      expect((await remove()).status).toBe(403);
    });
  });

  describe('the last active admin (OpenProject #4086)', () => {
    const lastAdmin = { error: LAST_ACTIVE_ADMIN };
    const calls: [string, () => Promise<Response>][] = [
      ['DELETE', remove],
      ['PUT isActive:false', () => put({ isActive: false })],
      ['PUT isAdmin:false', () => put({ isAdmin: false })],
      ['PUT every role false', () => put({ isAdmin: false, isTeacher: false, isStudent: false })],
    ];

    it.each(calls)(
      '%s is refused (409) before any ban when the target is the only one',
      async (_n, call) => {
        activeAdmins = [{ id: targetUserId }];
        const res = await call();
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual(lastAdmin);
        expect(steps).toEqual([]);
      }
    );

    it.each(calls)('%s answers the database refusal with 409 and fixed text', async (_n, call) => {
      updateError = { code: PG_LAST_ACTIVE_ADMIN, message: 'last_active_admin: secret db detail' };
      const res = await call();
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual(lastAdmin);
      // A deactivation set the ban first; it is lifted again, the profile is still active.
      expect(steps.filter((step) => step === 'ban').length).toBe(
        steps.filter((step) => step === 'unban').length
      );
    });

    it('does not ask who the admins are for an edit that keeps the role', async () => {
      activeAdmins = [{ id: targetUserId }];
      expect((await put({ full_name: 'Ada', isAdmin: true })).status).toBe(200);
    });
  });

  it('refuses DELETE to a teacher (403: signed in, no permission)', async () => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'teacher-id' },
      isAdmin: false,
      isTeacher: true,
    });
    expect((await remove()).status).toBe(403);
    expect(steps).toEqual([]);
  });

  it('answers 401 to DELETE without a session', async () => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({ user: null });
    expect((await remove()).status).toBe(401);
    expect(steps).toEqual([]);
  });
});

describe('GET /api/users/[id] - teacher notes (#1096)', () => {
  function readMock(note: { notes: string } | null, noteError: { message: string } | null = null) {
    const tables: string[] = [];
    const profile = { id: targetUserId, full_name: 'Ada', email: 'ada@example.com' };
    const from = jest.fn((table: string) => {
      tables.push(table);
      const builder = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: profile, error: null }),
        maybeSingle: jest.fn().mockResolvedValue({ data: note, error: noteError }),
      };
      return builder;
    });
    return { client: { from }, tables };
  }

  beforeEach(() => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'admin-id' },
      isAdmin: true,
    });
  });

  it('answers 401 without a session and 403 to a signed-in teacher (#3754)', async () => {
    const req = () => new Request('http://localhost/api/users/' + targetUserId);
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({ user: null, isAdmin: false });
    expect((await GET(req(), { params: paramsPromise })).status).toBe(401);
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'teacher-id' },
      isAdmin: false,
      isTeacher: true,
    });
    expect((await GET(req(), { params: paramsPromise })).status).toBe(403);
  });

  it('reads the notes from student_private_notes, not the profile row', async () => {
    const { client, tables } = readMock({ notes: 'Wants to play Wonderwall' });
    (createClient as jest.Mock).mockResolvedValue(client);

    const res = await GET(new Request('http://localhost/api/users/' + targetUserId), {
      params: paramsPromise,
    });

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      id: targetUserId,
      notes: 'Wants to play Wonderwall',
    });
    expect(tables).toEqual(['profiles', 'student_private_notes']);
  });

  it('answers 500 when the notes query fails, never notes: null', async () => {
    (createClient as jest.Mock).mockResolvedValue(
      readMock(null, { message: 'permission denied' }).client
    );

    const res = await GET(new Request('http://localhost/api/users/' + targetUserId), {
      params: paramsPromise,
    });

    expect(res.status).toBe(500);
  });

  it('returns notes: null when the student has none', async () => {
    (createClient as jest.Mock).mockResolvedValue(readMock(null).client);

    const res = await GET(new Request('http://localhost/api/users/' + targetUserId), {
      params: paramsPromise,
    });

    await expect(res.json()).resolves.toMatchObject({ notes: null });
  });
});

describe('PUT /api/users/[id] - teacher edits own student (#1178)', () => {
  const rpc = jest.fn();
  const from = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    rpc.mockResolvedValue({ data: null, error: null });
    (createClient as jest.Mock).mockResolvedValue({ rpc, from });
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'teacher-auth-id' },
      profileId: 'teacher-profile-id',
      isAdmin: false,
      isTeacher: true,
    });
  });

  it('saves the card fields and archive through the RPC, never a direct update', async () => {
    const res = await PUT(
      makeRequest({ full_name: 'Fixed Name', skillLevel: 'advanced', studentStatus: 'archived' }),
      { params: paramsPromise }
    );

    expect(res.status).toBe(200);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith('teacher_update_student', {
      p_student_id: targetUserId,
      p_changes: { full_name: 'Fixed Name', skill_level: 'advanced', student_status: 'archived' },
    });
  });

  it.each([
    { isAdmin: true },
    { isTeacher: false },
    { isActive: false },
    { parentId: null },
    { lessonRate: 120 },
    { lessonRate: null },
    { billingCycle: 'weekly' },
  ])('refuses an admin-only field %p with 403', async (field) => {
    const res = await PUT(makeRequest({ full_name: 'X', ...field }), { params: paramsPromise });
    expect(res.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('answers 403 when the database says the student is not theirs', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'teacher_update_student: not your student' },
    });
    const res = await PUT(makeRequest({ full_name: 'X' }), { params: paramsPromise });
    expect(res.status).toBe(403);
  });

  it('keeps a student (no teacher role) out entirely', async () => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'student-auth-id' },
      profileId: 'student-profile-id',
      isAdmin: false,
      isTeacher: false,
    });
    const res = await PUT(makeRequest({ full_name: 'X' }), { params: paramsPromise });
    expect(res.status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('answers 401 to PUT without a session', async () => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({ user: null });
    const res = await PUT(makeRequest({ full_name: 'X' }), { params: paramsPromise });
    expect(res.status).toBe(401);
  });

  it('refuses an empty body with 400 and never calls the RPC', async () => {
    const res = await PUT(makeRequest({}), { params: paramsPromise });
    expect(res.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('answers 500 with fixed text when the RPC fails, never the database message', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'relation secret_x' } });
    const res = await PUT(makeRequest({ full_name: 'X' }), { params: paramsPromise });
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret_x');
  });

  it('keeps the database message out of the 403 too', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'row policy secret_y' } });
    const res = await PUT(makeRequest({ full_name: 'X' }), { params: paramsPromise });
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).not.toContain('secret_y');
  });
});

describe('/api/users/[id] - input validation', () => {
  const admin = { user: { id: 'admin-auth' }, profileId: 'admin-profile', isAdmin: true };
  const from = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue(admin);
    (createClient as jest.Mock).mockResolvedValue({ from, rpc: jest.fn() });
  });

  it.each(['not-a-uuid', '1', "x'--", '00000000-0000-0000-0000-00000000000g'])(
    'answers 400 to a bad id %p on GET, PUT and DELETE without touching the database',
    async (id) => {
      const params = { params: Promise.resolve({ id }) };
      const get = await GET(new Request('http://localhost/api/users/x'), params);
      const put = await PUT(makeRequest({ full_name: 'Ada' }), params);
      const del = await DELETE(
        new Request('http://localhost/api/users/x', { method: 'DELETE' }),
        params
      );
      expect([get.status, put.status, del.status]).toEqual([400, 400, 400]);
      expect(from).not.toHaveBeenCalled();
    }
  );

  const put = (body: Record<string, unknown>) => PUT(makeRequest(body), { params: paramsPromise });

  it.each([
    ['empty name', { full_name: '' }],
    ['blank name', { full_name: '   ' }],
    ['256-character name', { full_name: 'a'.repeat(256) }],
    ['negative rate', { lessonRate: -1 }],
    ['rate above the cap', { lessonRate: 100001 }],
    ['weekday 0', { lessonDayOfWeek: 0 }],
    ['weekday 8', { lessonDayOfWeek: 8 }],
    ['month 13', { startDate: '2026-13-01' }],
    ['30 February', { startDate: '2026-02-30' }],
    ['year 1800', { startDate: '1800-01-01' }],
    ['year 2200', { startDate: '2200-01-01' }],
  ])('answers 400 to %s', async (_label, body) => {
    expect((await put(body)).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
  });

  it.each([
    ['a 255-character name', { full_name: 'a'.repeat(255) }],
    ['weekday 1', { lessonDayOfWeek: 1 }],
    ['weekday 7', { lessonDayOfWeek: 7 }],
    ['rate 0', { lessonRate: 0 }],
    ['rate at the cap', { lessonRate: 100000 }],
    ['a leap day', { startDate: '2028-02-29' }],
    ['the first year', { startDate: '1900-01-01' }],
    ['the last year', { startDate: '2100-12-31' }],
  ])('accepts %s', async (_label, body) => {
    const builder = {
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: targetUserId }, error: null }),
    };
    from.mockReturnValue(builder);
    (createAdminClient as jest.Mock).mockReturnValue({});
    expect((await put(body)).status).toBe(200);
  });
});

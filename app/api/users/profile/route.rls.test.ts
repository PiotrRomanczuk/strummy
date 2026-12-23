/**
 * A person editing their own profile, on the real stack (OpenProject #4089).
 *
 * The route runs as the signed-in student; the database is the judge of what
 * changed. Every test ends by reading the row back with the service client.
 *
 * @see app/api/users/profile/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  readRlsEnv,
  signInAs,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { PUT } from './route';

type Person = Awaited<ReturnType<typeof createRlsUser>>;

/** Columns a student must never be able to change on their own row. */
const FORBIDDEN = [
  'email',
  'user_id',
  'is_admin',
  'is_teacher',
  'is_student',
  'is_active',
  'parent_id',
  'student_status',
  'lesson_rate',
  'notes',
  'is_development',
].join(', ');

describeIfRls('PUT /api/users/profile — editing your own profile', () => {
  const accountIds: string[] = [];
  let service: SupabaseClient;
  let me: Person;
  let other: Person;
  let demo: Person;

  const create = async (label: string, overrides: Record<string, unknown> = {}) => {
    const created = await createRlsUser(service, 'student', label, {
      is_development: false,
      ...overrides,
    });
    accountIds.push(created.userId);
    return created;
  };
  const row = async (id: string) => {
    const { data, error } = await service.from('profiles').select('*').eq('id', id).single();
    if (error) throw new Error(error.message);
    return data as Record<string, unknown>;
  };
  const put = async (body: unknown) =>
    readResponse(await PUT(apiRequest('/api/users/profile', { method: 'PUT', body })));
  const avatar = (name: string) =>
    `${readRlsEnv()!.supabaseUrl}/storage/v1/object/public/avatars/${name}.png`;

  beforeAll(async () => {
    service = createServiceClient();
    me = await create('own-edit');
    other = await create('own-edit-other');
    demo = await create('own-edit-demo', { is_development: true });
  }, 60_000);

  beforeEach(async () => {
    await actAs(me);
  });

  afterAll(async () => {
    if (!service) return;
    const failed: string[] = [];
    // The profile goes with its account.
    for (const id of accountIds) {
      const { error } = await service.auth.admin.deleteUser(id);
      if (error) failed.push(`account ${id}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('saves name, phone, language and picture, and full_name follows the name', async () => {
    const picture = avatar(`${me.userId}/avatar`);
    const { status, json } = await put({
      first_name: ' Jane ',
      last_name: 'Doe',
      phone: '+48 600 700 800',
      locale: 'pl',
      avatar_url: picture,
    });
    expect(status).toBe(200);
    expect(json).toMatchObject({ first_name: 'Jane', last_name: 'Doe', full_name: 'Jane Doe' });
    expect(await row(me.id)).toMatchObject({
      first_name: 'Jane',
      last_name: 'Doe',
      full_name: 'Jane Doe',
      phone: '+48 600 700 800',
      locale: 'pl',
      avatar_url: picture,
    });
  }, 60_000);

  it('changing only the last name rebuilds full_name from the stored first name', async () => {
    await put({ first_name: 'Jane', last_name: 'Doe' });
    expect((await put({ last_name: 'Smith' })).status).toBe(200);
    expect(await row(me.id)).toMatchObject({ first_name: 'Jane', full_name: 'Jane Smith' });
  }, 60_000);

  it('an explicit full_name is stored as sent', async () => {
    expect((await put({ full_name: 'Dr Jane Doe' })).status).toBe(200);
    expect((await row(me.id)).full_name).toBe('Dr Jane Doe');
  }, 60_000);

  it('a body naming a protected field is refused and nothing changes', async () => {
    const before = await row(me.id);
    for (const extra of [
      { is_admin: true },
      { is_teacher: true },
      { parent_id: other.id },
      { student_status: 'inactive' },
      { is_active: false },
      { lesson_rate: 1 },
      { email: 'x@example.com' },
      { user_id: other.userId },
      { notes: 'x' },
    ]) {
      expect((await put({ first_name: 'Changed', ...extra })).status).toBe(400);
    }
    expect(await row(me.id)).toEqual(before);
  }, 60_000);

  it('the database itself refuses a student who writes a protected column directly', async () => {
    const before = await row(me.id);
    const mine = await signInAs(me.email, me.password);
    const attempts: Record<string, unknown>[] = [
      { is_admin: true },
      { is_teacher: true },
      { parent_id: other.id },
      { student_status: 'inactive' },
      { is_active: false },
      { lesson_rate: 99 },
      { notes: 'x' },
    ];
    for (const attempt of attempts) {
      const { data, error } = await mine.from('profiles').update(attempt).eq('id', me.id).select();
      expect(error !== null || (data ?? []).length === 0).toBe(true);
    }
    const after = await row(me.id);
    for (const key of FORBIDDEN.split(', ')) expect(after[key]).toEqual(before[key]);
  }, 60_000);

  it("a student cannot change another student's profile", async () => {
    const before = await row(other.id);
    expect((await put({ first_name: 'Hijack', id: other.id })).status).toBe(400);
    expect((await put({ first_name: 'Mine only' })).status).toBe(200);
    const mine = await signInAs(me.email, me.password);
    const { data } = await mine
      .from('profiles')
      .update({ full_name: 'Hijacked' })
      .eq('id', other.id)
      .select();
    expect(data ?? []).toHaveLength(0);
    expect(await row(other.id)).toEqual(before);
  }, 60_000);

  it('a picture from another host or a script address is refused', async () => {
    const before = (await row(me.id)).avatar_url;
    for (const avatar_url of [
      'javascript:alert(1)',
      'data:image/png;base64,AAAA',
      'https://evil.example.com/storage/v1/object/public/avatars/a.png',
    ]) {
      expect((await put({ avatar_url })).status).toBe(400);
    }
    expect((await row(me.id)).avatar_url).toBe(before);
  }, 60_000);

  it('a demo account is refused and keeps its profile', async () => {
    await actAs(demo);
    const before = await row(demo.id);
    expect((await put({ first_name: 'Changed' })).status).toBe(403);
    expect(await row(demo.id)).toEqual(before);
  }, 60_000);

  it('a visitor without a session gets 401', async () => {
    actAsAnonymous();
    expect((await put({ first_name: 'Nobody' })).status).toBe(401);
  }, 60_000);
});

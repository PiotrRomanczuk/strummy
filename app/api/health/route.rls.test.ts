/**
 * `GET /api/health` against the real dev stack (#2902): the shape the admin
 * dashboard and the debug page read, and who may call it.
 *
 * External providers are switched off for the run (their env removed), so
 * only the Supabase check leaves the machine — to the dev stack.
 */
import { GET } from './route';
import type { HealthResponse } from '@/types/health';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  type SeededUser,
} from '@/lib/testing/rls';

const EXTERNAL_ENV = [
  'NEXT_PUBLIC_SUPABASE_REMOTE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SPOTIFY_CLIENT_ID',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_SERVICE_ACCOUNT_KEY',
  'OPENROUTER_API_KEY',
  'OLLAMA_BASE_URL',
  'SMTP_HOST',
];

describeIfRls('GET /api/health (real database)', () => {
  let service: ReturnType<typeof createServiceClient>;
  const saved: Record<string, string | undefined> = {};
  let admin: Omit<SeededUser, 'client'>;
  let teacher: Omit<SeededUser, 'client'>;

  beforeAll(async () => {
    for (const key of EXTERNAL_ENV) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
    service = createServiceClient();
    const tag = `health-${Date.now()}`;
    admin = await createRlsUser(service, 'admin', tag);
    teacher = await createRlsUser(service, 'teacher', tag);
  }, 30_000);

  afterAll(async () => {
    for (const key of EXTERNAL_ENV) if (saved[key] !== undefined) process.env[key] = saved[key];
    for (const user of [admin, teacher]) {
      if (user) await service.auth.admin.deleteUser(user.userId);
    }
  });

  it('gives an admin every service with its old fields plus a stable id and message code', async () => {
    await actAs(admin);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as HealthResponse;

    expect(Object.keys(body.services)).toEqual([
      'supabaseLocal',
      'supabaseRemote',
      'spotify',
      'googleCalendar',
      'googleDrive',
      'gmailSmtp',
      'openrouter',
      'ollama',
    ]);
    expect(Object.values(body.services).map((s) => s.id)).toEqual([
      'supabase_local',
      'supabase_remote',
      'spotify',
      'google_calendar',
      'google_drive',
      'email_smtp',
      'openrouter',
      'ollama',
    ]);
    for (const check of Object.values(body.services)) {
      expect(check).toEqual(
        expect.objectContaining({
          name: expect.any(String),
          status: expect.any(String),
          checkedAt: expect.any(String),
          messageCode: expect.any(String),
        })
      );
    }
    expect(body.services.supabaseLocal).toMatchObject({ status: 'healthy', messageCode: 'ok' });
    expect(body.services.spotify).toMatchObject({
      name: 'Spotify',
      status: 'unconfigured',
      message: 'Not configured',
      messageCode: 'not_configured',
    });
    // Ollama defaults to localhost, which may or may not run one.
    expect(['not_running_optional', 'models_available']).toContain(
      body.services.ollama.messageCode
    );
    expect(['healthy', 'degraded', 'error']).toContain(body.overall);
    expect(Array.isArray(body.crons)).toBe(true);
  });

  it('refuses a teacher', async () => {
    await actAs(teacher);
    expect((await GET()).status).toBe(403);
  });

  it('refuses an anonymous caller', async () => {
    actAsAnonymous();
    expect((await GET()).status).toBe(401);
  });
});

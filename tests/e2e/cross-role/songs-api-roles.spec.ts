import { randomUUID } from 'node:crypto';

import type { APIRequestContext } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { test, expect } from '../../fixtures';
import { assertNotDeployedRun } from '../../helpers/deployed-target';
import { assertNotProduction } from '../../helpers/prod-guard';
import { TEST_CREDENTIALS } from '../../helpers/auth';
import { adminClient, getStudentId } from '../../helpers/seed-ids';

/**
 * Who may call the songs module's API routes that have no screen — @security.
 *
 * Real role accounts of the dev stack, real GoTrue JWTs, real HTTP. Only calls
 * that stop at the gate or at input validation are made: nothing here reaches
 * Spotify, Google Drive or an AI provider. The anonymous refusal of every
 * endpoint is pinned in api-anonymous-access.spec.ts.
 */

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

type Role = 'student' | 'teacher' | 'admin';
type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
type Call = [method: Method, path: string, body?: unknown];

const bearer: Record<Role, string> = { student: '', teacher: '', admin: '' };
let api: APIRequestContext;

async function accessToken(role: Role): Promise<string> {
  const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword(TEST_CREDENTIALS[role]);
  if (error || !data.session) throw new Error(`sign in ${role}: ${error?.message}`);
  return data.session.access_token;
}

async function statusOf(role: Role, [method, path, body]: Call): Promise<number> {
  const res = await api.fetch(path, {
    method,
    headers: { Authorization: `Bearer ${bearer[role]}` },
    data: body,
    failOnStatusCode: false,
  });
  return res.status();
}

/** Every call must answer `expected` for `role`; failures name the call. */
async function expectAll(role: Role, expected: number, calls: Call[]) {
  for (const call of calls) {
    expect(await statusOf(role, call), `${role} ${call[0]} ${call[1]}`).toBe(expected);
  }
}

const SONG = randomUUID();
const MISSING = randomUUID();

const ADMIN_ONLY_SPOTIFY: Call[] = [
  ['GET', '/api/spotify/matches'],
  ['GET', '/api/spotify/matches/count'],
  ['POST', '/api/spotify/matches/approve', {}],
  ['POST', '/api/spotify/matches/reject', {}],
  ['POST', '/api/spotify/matches/action', {}],
  ['POST', '/api/spotify/sync', {}],
  ['POST', '/api/spotify/sync/stream', {}],
  ['GET', '/api/spotify/now-playing'],
  ['POST', '/api/admin/spotify-enrich', {}],
  ['POST', '/api/spotify/send-to-strummy', {}],
  ['GET', '/api/admin/drive-sync'],
  ['POST', '/api/admin/drive-sync', {}],
  ['POST', '/api/admin/drive-videos/create-from-spotify', {}],
];

const STAFF_SPOTIFY: Call[] = [
  ['GET', '/api/spotify/search?q=x'],
  ['GET', '/api/spotify/features?id=abc'],
  ['GET', '/api/spotify/track-from-url?url=x'],
  ['POST', '/api/song/from-spotify', {}],
];

const STAFF_STATS: Call[] = [
  ['GET', '/api/song/stats/advanced'],
  ['GET', '/api/song/stats/chords'],
  ['GET', '/api/song/stats/engagement'],
];

const ADMIN_ONLY_DATA: Call[] = [
  ['GET', '/api/song/stats'],
  ['GET', '/api/song/export?format=json'],
];

const STAFF_WRITES: Call[] = [
  ['POST', `/api/song/${SONG}/videos`, {}],
  ['PATCH', `/api/song/${SONG}/videos/${MISSING}`, { title: 'x' }],
  ['DELETE', `/api/song/${SONG}/videos/${MISSING}`],
  ['POST', '/api/drive/files', {}],
  ['PATCH', `/api/drive/files/${MISSING}`, { title: 'x' }],
  ['DELETE', `/api/drive/files/${MISSING}`],
  ['POST', '/api/drive/files/upload-url', {}],
  ['POST', `/api/song/${SONG}/videos/upload-url`, {}],
];

test.describe.configure({ mode: 'serial' });

test.describe('Songs API — who gets through @security @cross-role @songs', () => {
  test.beforeAll(async ({ playwright, baseURL }) => {
    test.skip(!SUPABASE_URL || !ANON_KEY, 'needs the dev stack URL and anon key');
    assertNotDeployedRun('sign in the role accounts');
    assertNotProduction(SUPABASE_URL, 'sign in the role accounts');
    for (const role of ['student', 'teacher', 'admin'] as const)
      bearer[role] = await accessToken(role);
    api = await playwright.request.newContext({ baseURL });
  });

  test.afterAll(async () => {
    await api?.dispose();
  });

  test("Spotify review and sync, and imports from the owner's accounts, are admin-only", async () => {
    await expectAll('student', 403, ADMIN_ONLY_SPOTIFY);
    await expectAll('teacher', 403, ADMIN_ONLY_SPOTIFY);
  });

  test('Spotify lookups and imports are for staff; a student is refused', async () => {
    await expectAll('student', 403, STAFF_SPOTIFY);
    // A teacher passes the gate and is stopped by input validation, never by Spotify.
    expect(await statusOf('teacher', ['GET', '/api/spotify/features'])).toBe(400);
    expect(await statusOf('teacher', ['GET', '/api/spotify/search'])).toBe(400);
  });

  test('statistics and export: students refused, teachers see only the teaching stats', async () => {
    await expectAll('student', 403, [...STAFF_STATS, ...ADMIN_ONLY_DATA]);
    await expectAll('teacher', 403, ADMIN_ONLY_DATA);
    await expectAll('teacher', 200, [['GET', '/api/song/stats/engagement']]);
    await expectAll('admin', 200, [['GET', '/api/song/export?format=json']]);
  });

  test('song videos and library files are staff-only to change', async () => {
    await expectAll('student', 403, STAFF_WRITES);
  });

  test('a teacher gets 404 for a video or file that does not exist', async () => {
    await expectAll('teacher', 404, [
      ['PATCH', `/api/song/${SONG}/videos/${MISSING}`, { title: 'x' }],
      ['DELETE', `/api/song/${SONG}/videos/${MISSING}`],
      ['PATCH', `/api/drive/files/${MISSING}`, { title: 'x' }],
      ['DELETE', `/api/drive/files/${MISSING}`],
    ]);
  });

  test('repertoire: a student cannot bulk-add, and reads only their own status history', async () => {
    await expectAll('student', 403, [['POST', '/api/repertoire/bulk', { entries: [] }]]);

    expect(await statusOf('student', ['GET', '/api/student/song-status-history'])).toBe(200);
    const own = await getStudentId(adminClient());
    expect(
      await statusOf('student', ['GET', `/api/student/song-status-history?studentId=${own}`])
    ).toBe(200);
    expect(
      await statusOf('student', ['GET', `/api/student/song-status-history?studentId=${MISSING}`])
    ).toBe(403);
  });

  test('bulk song delete is admin-only', async () => {
    const call: Call = ['DELETE', `/api/song/bulk?ids=${MISSING}`];
    await expectAll('student', 403, [call]);
    await expectAll('teacher', 403, [call]);
  });
});

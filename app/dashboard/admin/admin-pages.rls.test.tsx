/**
 * Every admin-only page checks the role itself, with real sessions on the real
 * database. proxy.ts turns people away from `/dashboard/admin/**` first
 * (proxy.admin-gate.rls.test.ts); `/dashboard/logs` and the admin pages under
 * `/dashboard/users` have no gate but the one tested here.
 *
 * The page functions are called as Next calls them. A new page under
 * app/dashboard/admin has to be added below: the last test names it.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { readdirSync } from 'node:fs';
import path from 'node:path';

import type { SupabaseClient } from '@supabase/supabase-js';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  resumeSession,
  updateRow,
} from '@/lib/testing/rls';

import DeletionRequestsPage from '../users/deletion-requests/page';
import UserAccountPage from '../users/[id]/account/page';
import SystemLogsPage from '../logs/page';
import AdminDebugPage from './debug/page';
import ImportLogsPage from './import-logs/page';
import PromptsPage from './prompts/page';
import RecordingPathPage from './recording-path/page';
import RepertoireStatsPage from './repertoire-stats/page';
import SpotifyConnectPage from './spotify-connect/page';
import TeacherLeadsPage from './teacher-leads/page';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('next/navigation', () => ({
  ...jest.requireActual('next/navigation'),
  notFound: () => {
    throw new Error('NOT FOUND');
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

type Person = Awaited<ReturnType<typeof createRlsUser>>;

const ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';
const noQuery = { searchParams: Promise.resolve({}) };

/** Address → the page. Under /dashboard/admin the address is also the folder. */
const PAGES: Record<string, () => Promise<unknown>> = {
  '/dashboard/logs': () => SystemLogsPage(noQuery),
  '/dashboard/users/deletion-requests': () => DeletionRequestsPage(),
  [`/dashboard/users/${ACCOUNT_ID}/account`]: () =>
    UserAccountPage({ params: Promise.resolve({ id: ACCOUNT_ID }) }),
  '/dashboard/admin/debug': () => AdminDebugPage(),
  '/dashboard/admin/import-logs': () => ImportLogsPage(),
  '/dashboard/admin/prompts': () => PromptsPage(),
  '/dashboard/admin/recording-path': () => RecordingPathPage(),
  '/dashboard/admin/repertoire-stats': () => RepertoireStatsPage(noQuery),
  '/dashboard/admin/spotify-connect': () => SpotifyConnectPage(),
  '/dashboard/admin/teacher-leads': () => TeacherLeadsPage(noQuery),
};

/** Pages under app/dashboard/admin that are not in PAGES, and why. */
const NOT_LISTED: Record<string, string> = {
  '/dashboard/admin/data-quality': 'only redirects to repertoire-stats',
  '/dashboard/admin/drive-videos': 'static empty state; proxy.ts is its only gate',
  '/dashboard/admin/lab': 'requireLabAdmin, lib/private-data/access.test.ts',
};

/** 'open', or where the page sent the caller. */
const open = (address: string): Promise<string> =>
  PAGES[address]().then(
    (element) => (element ? 'open' : 'empty'),
    (error: Error) => error.message
  );
const openAll = async () => {
  const seen: Record<string, string> = {};
  for (const address of Object.keys(PAGES)) seen[address] = await open(address);
  return seen;
};
const everyPage = (answer: (address: string) => string) =>
  Object.fromEntries(Object.keys(PAGES).map((address) => [address, answer(address)]));

describeIfRls('admin pages — each one checks the role itself', () => {
  let service: SupabaseClient;
  const people: Person[] = [];

  /** An ordinary (not demo) account holding exactly these flags, signed in. */
  const signIn = async (tag: string, flags: Record<string, boolean>) => {
    const person = await createRlsUser(service, 'student', `admin-pages-${tag}`, {
      is_student: false,
      is_development: false,
      ...flags,
    });
    people.push(person);
    await actAs(person);
    return person;
  };

  beforeAll(() => {
    service = createServiceClient();
  });

  afterAll(async () => {
    const failed: string[] = [];
    for (const { userId } of people) {
      const { error } = await service.auth.admin.deleteUser(userId);
      if (error) failed.push(`account ${userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('sends a signed-out visitor to sign-in, with the way back', async () => {
    actAsAnonymous();
    expect(await openAll()).toEqual(everyPage((page) => `REDIRECT /sign-in?redirect=${page}`));
  }, 60_000);

  it.each<[string, Record<string, boolean>]>([
    ['a teacher', { is_teacher: true }],
    ['a student', { is_student: true }],
    ['a parent', { is_parent: true }],
    ['an account with no role', {}],
  ])(
    'sends %s to the dashboard',
    async (_who, flags) => {
      await signIn('refused', flags);
      expect(await openAll()).toEqual(everyPage(() => 'REDIRECT /dashboard'));
    },
    60_000
  );

  it('opens for an admin, and closes on the same session once they are deactivated', async () => {
    const admin = await signIn('admin', { is_admin: true });
    const session = currentSession();
    expect(await openAll()).toEqual(
      // Nobody has this id: the admin gets past the role check and is told so.
      everyPage((page) => (page.endsWith('/account') ? 'NOT FOUND' : 'open'))
    );

    await updateRow(service, 'profiles', admin.id, { is_active: false });
    resumeSession(session);
    expect(await openAll()).toEqual(everyPage((page) => `REDIRECT /sign-in?redirect=${page}`));
  }, 90_000);

  it('lists every page under app/dashboard/admin', () => {
    const root = path.join(process.cwd(), 'app/dashboard/admin');
    const found = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => path.basename(file) === 'page.tsx')
      .map((file) => `/dashboard/admin/${path.dirname(file)}`);
    const isKnown = (page: string) =>
      page in PAGES ||
      Object.keys(NOT_LISTED).some((known) => page === known || page.startsWith(`${known}/`));
    expect(found.length).toBeGreaterThan(5);
    expect(found.filter((page) => !isKnown(page))).toEqual([]);
  });
});

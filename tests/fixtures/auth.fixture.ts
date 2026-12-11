/* eslint-disable @typescript-eslint/no-require-imports, react-hooks/rules-of-hooks */
import { type Page } from '@playwright/test';

import { withMandatoryScreenshots as base } from './screenshot.fixture';
import * as fs from 'fs';
import * as path from 'path';

import {
  DEMO_PASSWORD,
  DEMO_STUDENT_EMAIL,
  DEMO_TEACHER_EMAIL,
} from '@/lib/demo/demo-accounts.constants';

import { isDeployedRun } from '../helpers/deployed-target';

/**
 * Reuse a cached session only while its access token has this long left.
 *
 * It must cover the token-refresh margin of `@supabase/auth-js` (90 s:
 * `EXPIRY_MARGIN_MS`) plus the longest test (120 s). Inside that margin any
 * Supabase client — the proxy, a server component, the browser — refreshes
 * the token, which rotates the refresh token. The cached file still holds the
 * old one, so the next worker that reuses it presents a refresh token that was
 * already used; past `refresh_token_reuse_interval` (10 s) GoTrue treats that
 * as theft and revokes the whole session family. Every page then lands on
 * /sign-in mid-test. With the old 60 s margin this hit whichever spec happened
 * to run in that window (2026-12-09: my-skills, practice-chords-access).
 */
const SESSION_REUSE_MARGIN_SEC = 10 * 60;

/**
 * Decode the expires_at timestamp from a Supabase SSR auth cookie.
 * Supports both split-cookie format (sb-*-auth-token.0) and single-cookie
 * format (sb-*-auth-token), which depends on the Supabase SSR version and
 * session payload size.
 * Returns null if the file is missing, malformed, or doesn't contain a token.
 */
function getSessionExpiresAt(storagePath: string): number | null {
  try {
    const data = JSON.parse(fs.readFileSync(storagePath, 'utf-8'));
    const cookies: { name: string; value: string }[] = data.cookies ?? [];
    // Prefer the split-cookie .0 part; fall back to single-cookie format
    const tokenCookie =
      cookies.find((c) => /sb-.*-auth-token\.0$/.test(c.name)) ??
      cookies.find((c) => /sb-.*-auth-token$/.test(c.name));
    if (!tokenCookie) return null;
    const raw = Buffer.from(tokenCookie.value.replace(/^base64-/, ''), 'base64').toString('utf8');
    const m = raw.match(/"expires_at"\s*:\s*(\d+)/);
    return m ? parseInt(m[1], 10) : null;
  } catch {
    return null;
  }
}

/**
 * Authentication Fixture
 *
 * Provides session-cached authentication for fast test execution.
 * Sessions are saved to .auth/{role}.json files and reused across tests.
 *
 * Based on Playwright's recommended authentication pattern:
 * https://playwright.dev/docs/auth
 */

type Role = 'admin' | 'teacher' | 'student' | 'demo' | 'demoStudent' | 'parent';

interface AuthCredentials {
  email: string;
  password: string;
}

interface AuthFixtures {
  loginAs: (role: Role) => Promise<void>;
  logout: () => Promise<void>;
}

// Test credentials from environment
export const credentials: Record<Role, AuthCredentials> = {
  admin: {
    email: process.env.TEST_ADMIN_EMAIL || 'admin@dev.local',
    password: process.env.TEST_ADMIN_PASSWORD || 'test123_admin',
  },
  teacher: {
    email: process.env.TEST_TEACHER_EMAIL || 'teacher@dev.local',
    password: process.env.TEST_TEACHER_PASSWORD || 'test123_teacher',
  },
  student: {
    email: process.env.TEST_STUDENT_EMAIL || 'student@dev.local',
    password: process.env.TEST_STUDENT_PASSWORD || 'test123_student',
  },
  // Demo teacher account (read-only, mutation-guarded). Used by tests/e2e/demo/*.
  demo: {
    email: process.env.TEST_DEMO_EMAIL || DEMO_TEACHER_EMAIL,
    password: process.env.TEST_DEMO_PASSWORD || DEMO_PASSWORD,
  },
  // The student half of the same demo studio. A visitor arriving from a promo
  // link is shown the teacher's side, but the student view is half of what is
  // being demonstrated and nothing covered it until now.
  demoStudent: {
    email: process.env.TEST_DEMO_STUDENT_EMAIL || DEMO_STUDENT_EMAIL,
    password: process.env.TEST_DEMO_PASSWORD || DEMO_PASSWORD,
  },
  // Parent account (profiles.is_parent=true), linked via parent_id to
  // student@dev.local. Used by tests/e2e/parent/*.
  parent: {
    email: process.env.TEST_PARENT_EMAIL || 'parent@dev.local',
    password: process.env.TEST_PARENT_PASSWORD || 'test123_parent',
  },
};

// Session storage paths. A deployed-target run keeps its own cache: a cached
// localhost session would be reused against strummy.online (and vice versa) and
// silently land on /sign-in.
const authDir = isDeployedRun()
  ? path.join(__dirname, '..', '.auth', 'deployed')
  : path.join(__dirname, '..', '.auth');
if (!fs.existsSync(authDir)) {
  fs.mkdirSync(authDir, { recursive: true });
}
const getStoragePath = (role: Role) => path.join(authDir, `${role}.json`);

/**
 * Perform login for a specific role and save session state
 */
async function performLogin(page: Page, role: Role): Promise<void> {
  const creds = credentials[role];
  const storagePath = getStoragePath(role);

  // Navigate to sign-in page (use domcontentloaded to avoid slow Turbopack compilation waits)
  await page.goto('/sign-in', { waitUntil: 'domcontentloaded', timeout: 45000 });

  // Wait for form to be visible (handles isChecking state in sign-in page)
  await page.waitForSelector('[data-testid="signin-email"]', { state: 'visible', timeout: 30000 });

  // Fill in credentials using data-testid
  await page.fill('[data-testid="signin-email"]', creds.email);
  await page.fill('[data-testid="signin-password"]', creds.password);

  // Submit form using data-testid
  await page.click('[data-testid="signin-button"]');

  // Wait for successful login redirect (longer timeout for first compilation of dashboard)
  await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'domcontentloaded' });

  // Verify we're logged in by checking for main content (use first main element)
  await page.locator('main').first().waitFor({ state: 'visible', timeout: 30000 });

  // Save authenticated state
  await page.context().storageState({ path: storagePath });
}

export const test = base.extend<AuthFixtures>({
  /**
   * Login as a specific role with session caching
   *
   * @param role - The role to log in as (admin, teacher, student)
   *
   * @example
   * test('should view dashboard', async ({ page, loginAs }) => {
   *   await loginAs('teacher');
   *   await page.goto('/dashboard');
   * });
   */
  loginAs: async ({ page }, use) => {
    const loginFn = async (role: Role) => {
      const storagePath = getStoragePath(role);

      // Check if the cached access token is still valid (SESSION_REUSE_MARGIN_SEC left).
      // Without this check, an expired token reaches the server, which may refresh
      // it silently but cannot persist the new token (no middleware), so the browser
      // client ends up with a null session — breaking client-side auth even when the
      // server-rendered page appears fine.
      const expiresAt = getSessionExpiresAt(storagePath);
      const nowSec = Math.floor(Date.now() / 1000);
      const tokenFresh = expiresAt !== null && expiresAt > nowSec + SESSION_REUSE_MARGIN_SEC;

      if (tokenFresh) {
        // Try to use existing session
        try {
          await page
            .context()
            .addCookies(JSON.parse(require('fs').readFileSync(storagePath, 'utf-8')).cookies);

          // Verify the session is still valid. We must check the URL, NOT just that
          // a <main> element is visible: an expired session redirects /dashboard →
          // /sign-in, and the sign-in page ALSO renders a <main>, so a visibility
          // check silently accepts a logged-out session and every test then fails
          // on the sign-in page. A still-authenticated session stays on /dashboard.
          await page.goto('/dashboard', { waitUntil: 'domcontentloaded', timeout: 30000 });
          await page.locator('main').first().waitFor({ state: 'visible', timeout: 10000 });

          const onDashboard = new URL(page.url()).pathname.startsWith('/dashboard');
          if (onDashboard) {
            // Session is valid, reuse it
            return;
          }
        } catch {
          // Session file doesn't exist or is invalid — fall through to fresh login
        }
      }

      // Clear any stale cookies AND localStorage before doing a fresh login.
      // The Supabase browser client reads from localStorage (not just cookies) and
      // will call the Supabase API to validate/refresh the cached token, causing the
      // sign-in page's isChecking=true spinner to block the email form for 8-9 seconds.
      // Clearing both guarantees the client starts cold and shows the form immediately.
      await page.context().clearCookies();
      try {
        // Only works when a page is loaded; ignore if on about:blank
        if (page.url().startsWith('http')) {
          await page.evaluate(() => localStorage.clear());
        }
      } catch {
        // ignore
      }

      // Perform fresh login (token expired or cache miss)
      await performLogin(page, role);
    };

    await use(loginFn);
  },

  /**
   * Logout from current session
   *
   * @example
   * test('should logout', async ({ page, logout }) => {
   *   await logout();
   * });
   */
  logout: async ({ page }, use) => {
    const logoutFn = async () => {
      // Click user menu
      await page.click('[data-testid="user-menu"]');

      // Click logout button
      await page.click('[data-testid="logout-button"]');

      // Wait for redirect away from dashboard
      await page.waitForURL((url) => !url.pathname.includes('/dashboard'), {
        timeout: 10000,
      });
    };

    await use(logoutFn);
  },
});

export { expect } from '@playwright/test';

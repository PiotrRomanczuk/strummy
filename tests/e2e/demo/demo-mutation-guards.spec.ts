import { test, expect } from '../../fixtures';
import { AI_OFF_REASON, IS_AI_ENABLED } from '../../helpers/ai';
import { dashboardGreeting } from '../../helpers/dashboard';
import { suppressDemoTour } from '../../helpers/demo-tour';
import { waitForSongsList } from '../../helpers/songs-list';
import { purgeByToken } from '../../helpers/purge';
import { pickSongLevel, submitSongForm } from '../../helpers/song-form';

// Must match lib/auth/test-account-guard.ts — not imported because E2E tests
// are excluded from tsconfig and don't resolve @/ paths.
const TEST_ACCOUNT_MUTATION_ERROR = 'This action is not available on test accounts';
const RUN = Date.now();

/**
 * Demo Account Mutation Guards E2E Tests
 *
 * Verifies that demo accounts (the seeded demo teacher) can browse all pages
 * but are blocked from any data mutations, with proper error messages.
 *
 * 5 tests total (under the 10-test project limit).
 */
test.describe('Demo Account Mutation Guards', { tag: ['@demo', '@security'] }, () => {
  // The control test's song; the API only sets deleted_at.
  test.afterAll(() => purgeByToken('songs', 'title', RUN));

  // ── Test 1: Read-only browsing (Mobile) ────────────────────────────
  test('demo user can browse all pages without errors', async ({ page, loginAs }) => {
    test.setTimeout(120_000);
    await suppressDemoTour(page);
    await loginAs('demo');

    // Dashboard
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    // The greeting varies by hour on desktop ("Late night, Sarah." after 22:00)
    // and is "Hi, <name>" on phones; the helper picks the one this viewport renders.
    await expect(dashboardGreeting(page)).toBeVisible({ timeout: 15_000 });

    // Songs list — mobile uses card layout, desktop uses table
    await page.goto('/dashboard/songs');
    await waitForSongsList(page);
    await expect(page.locator('h1, h2').filter({ hasText: /songs/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    // Lessons list
    await page.goto('/dashboard/lessons');
    await page.waitForLoadState('networkidle');
    await expect(
      page
        .locator('h1, h2')
        .filter({ hasText: /lessons/i, visible: true })
        .first()
    ).toBeVisible({ timeout: 15_000 });

    // Assignments — page shows filter tabs directly (no heading on mobile)
    await page.goto('/dashboard/assignments');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(/all|overdue|in progress/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // AI page
    if (IS_AI_ENABLED) {
      await page.goto('/dashboard/ai/chat');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('[data-testid="ai-assistant-input"]')).toBeVisible({
        timeout: 15_000,
      });
    }
  });

  // ── Test 2: Song creation blocked (Mobile) ─────────────────────────
  test('demo user cannot create a song', async ({ page, loginAs }) => {
    // Rewritten: this drove a multi-step wizard via `field-*` testids and waited
    // for a POST /api/song. The form is a single page now and submits through
    // the `createSongAction` SERVER ACTION, so that response never arrived and
    // the testids do not exist. Assert the guard's message instead.
    await suppressDemoTour(page);
    await loginAs('demo');

    await page.goto('/dashboard/songs/new');
    await page.waitForLoadState('networkidle');

    await expect(page.locator('input[name="title"]')).toBeVisible({ timeout: 15_000 });
    await page.locator('input[name="title"]').fill('Demo Test Song');
    await page.locator('input[name="author"]').fill('Demo Artist');
    await pickSongLevel(page);

    // Desktop: "Create song" in the header. Phones: the step wizard's Create.
    await submitSongForm(page);

    await expect(page.getByText(TEST_ACCOUNT_MUTATION_ERROR).first()).toBeVisible({
      timeout: 15_000,
    });

    // Refused means refused: still on the form, nothing created.
    await expect(page).toHaveURL(/\/songs\/new/);
  });

  // ── Test 3: Every mutation endpoint (Mobile) ────────────────
  test('demo user is blocked by all mutation API endpoints', async ({ page, loginAs }) => {
    await suppressDemoTour(page);
    await loginAs('demo');

    // Wait for auth cookies to be available
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const endpoints = [
      { method: 'POST', path: '/api/song' },
      { method: 'POST', path: '/api/lessons' },
      { method: 'POST', path: '/api/assignments' },
      { method: 'POST', path: '/api/api-keys' },
      { method: 'POST', path: '/api/drive/files' },
      { method: 'POST', path: '/api/song/test-id/videos' },
    ];

    for (const { method, path } of endpoints) {
      const response = await page.request.fetch(`${page.url().split('/dashboard')[0]}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        data: JSON.stringify({}),
      });

      expect(response.status(), `${method} ${path} should return 403`).toBe(403);

      const body = await response.json();
      expect(body.error, `${method} ${path} should contain error message`).toContain(
        TEST_ACCOUNT_MUTATION_ERROR
      );
    }
  });

  // ── Test 4: AI conversation mutations blocked (Desktop only) ────────
  test('demo user cannot send AI messages', async ({ page, loginAs, browserName }) => {
    test.skip(!IS_AI_ENABLED, AI_OFF_REASON);
    // Skip on mobile — bottom nav overlaps the chat input fixed footer
    test.skip(
      !!page.viewportSize() && page.viewportSize()!.width < 768,
      'Mobile nav overlaps AI chat input'
    );
    test.slow(); // AI page may be slow to load
    await suppressDemoTour(page);
    await loginAs('demo');

    await page.goto('/dashboard/ai/chat');
    await page.waitForLoadState('networkidle');

    // Verify chat interface loads
    await expect(page.locator('[data-testid="ai-messages"]')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-testid="ai-assistant-input"]')).toBeVisible();

    // Type a message and attempt to send
    const input = page.locator('[data-testid="ai-assistant-input"]');
    await input.fill('Hello from demo');

    const sendButton = page.locator('[data-testid="ai-assistant-send"]');
    await expect(sendButton).toBeEnabled();
    await sendButton.click();

    // createConversation() is called first and returns error
    // The error surfaces as a system message in chat or a toast
    await expect(
      page
        .getByText(TEST_ACCOUNT_MUTATION_ERROR)
        .first()
        .or(
          page.locator('[data-testid="ai-messages"]').locator(`text=${TEST_ACCOUNT_MUTATION_ERROR}`)
        )
        .or(page.locator('[data-sonner-toast]').filter({ hasText: /test accounts/ }))
    ).toBeVisible({ timeout: 15_000 });
  });

  // ── Test 5: Non-demo teacher can still mutate (Desktop, control) ───
  test('non-demo teacher can create a song via API', async ({ page, loginAs }) => {
    await loginAs('teacher');

    // Navigate to establish auth context
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');

    const baseUrl = page.url().split('/dashboard')[0];

    // Call the same API endpoint that demo gets 403 on — teacher should succeed
    const response = await page.request.fetch(`${baseUrl}/api/song`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({
        title: `Control Song ${RUN}`,
        author: 'Control Artist',
        level: 'beginner',
        key: 'C',
      }),
    });

    expect(response.status(), 'teacher POST /api/song').toBe(201);
  });
});

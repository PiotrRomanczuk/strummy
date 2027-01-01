import { test, expect } from '../../fixtures';

/**
 * The Spotify connection page (/dashboard/admin/spotify-connect), admin-only.
 *
 *  SC1 — an admin sees the "Not connected" state with the Connect button
 *        (the dev stack has no Spotify account linked; the page only asks
 *        the read-only now-playing route, nothing is written or authorised).
 *  SC2 — a teacher is sent back to the dashboard.
 */

const PAGE = '/dashboard/admin/spotify-connect';

test.describe('Spotify connection page', { tag: ['@admin', '@cross-role', '@songs'] }, () => {
  test('SC1 an admin sees that Spotify is not connected and can start connecting', async ({
    page,
    loginAs,
  }) => {
    await loginAs('admin');
    await page.goto(PAGE);

    await expect(page.getByRole('heading', { name: 'Spotify connection' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('spotify-status')).toHaveText('Not connected', {
      timeout: 15_000,
    });
    await expect(page.getByRole('link', { name: 'Connect Spotify' })).toHaveAttribute(
      'href',
      '/api/spotify/authorize'
    );
  });

  test('SC2 a teacher is redirected away', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(PAGE);

    await page.waitForURL((url) => !url.pathname.includes('spotify-connect'), { timeout: 15_000 });
    await expect(page.getByTestId('spotify-status')).toHaveCount(0);
  });
});

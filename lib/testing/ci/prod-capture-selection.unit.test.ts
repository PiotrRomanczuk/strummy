import type { PlaywrightTestConfig } from '@playwright/test';

// The Playwright runtime does not load under Jest; the configs only need these two.
jest.mock('@playwright/test', () => ({
  defineConfig: (config: unknown) => config,
  devices: new Proxy({}, { get: () => ({}) }),
}));

/**
 * playwright.prod-capture.config.ts spreads the prod config. Its projects must keep the
 * `@prod-safe` filter: without it every spec would run against production.
 */
describe('prod audit selection', () => {
  it('runs only @prod-safe tests, on every project', async () => {
    const config: PlaywrightTestConfig = (await import('../../../playwright.prod-capture.config'))
      .default;
    expect(config.projects?.length).toBeGreaterThan(0);
    for (const project of config.projects ?? []) {
      expect(String(project.grep)).toContain('@prod-safe');
    }
  });
});

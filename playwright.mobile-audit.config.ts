import { defineConfig, devices } from '@playwright/test';
import * as dotenv from 'dotenv';

// Mobile standard audit (tests/mobile-audit/, docs/DESIGN_SYSTEM.md §10).
// Opt-in: the default config only picks up *.spec.ts. It starts no server —
// point PLAYWRIGHT_BASE_URL at a running `npm run dev` of the code to audit.
dotenv.config({ path: '.env.local' });

export default defineConfig({
  testDir: './tests/mobile-audit',
  testMatch: /.*\.audit\.ts/,
  timeout: 45 * 60 * 1000,
  fullyParallel: true,
  workers: 2,
  retries: 0,
  outputDir: 'test-results/mobile-audit',
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    // Chromium at an iPhone's size: no WebKit on the runner. Layout numbers
    // match; iOS-only behaviour (focus zoom) is inferred from font size.
    ...devices['iPhone 13'],
    browserName: 'chromium',
    locale: 'en-US',
    timezoneId: 'Europe/Warsaw',
    contextOptions: { reducedMotion: 'reduce' },
    navigationTimeout: 60 * 1000,
  },
});

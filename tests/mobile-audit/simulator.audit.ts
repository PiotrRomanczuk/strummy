import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { test } from '@playwright/test';

import { credentials } from '../fixtures/auth.fixture';
import { adminClient } from '../helpers/seed-ids';
import { auditRoutes } from './routes';
import { agentScript } from './sim-agent';
import { startAuditProxy } from './sim-proxy';
import { SimTour, type SimRole } from './sim-tour';

/**
 * The mobile standard audit in the real Safari of the iOS Simulator (macOS
 * only). Playwright only runs the script here; no Playwright browser opens.
 * A proxy in front of `npm run dev` adds a measuring script to each page,
 * Safari walks every page as each role, and the proxy writes the results to
 * `MOBILE_AUDIT_OUT/sim-<role>.json`. Run (dev server on :3000, a booted
 * simulator):
 *
 *   MOBILE_AUDIT_SIM=<udid> npx playwright test \
 *     --config=playwright.mobile-audit.config.ts --project=ios-simulator
 */
const OUT = path.resolve(process.env.MOBILE_AUDIT_OUT ?? 'mobile-audit-out');
const SIM = process.env.MOBILE_AUDIT_SIM ?? 'booted';
const TARGET_PORT = Number(process.env.MOBILE_AUDIT_TARGET_PORT ?? 3000);
const PROXY_PORT = Number(process.env.MOBILE_AUDIT_PROXY_PORT ?? 3101);
const STALL_MS = 90_000;

const openInSimulator = (url: string): void => {
  execFileSync('xcrun', ['simctl', 'openurl', SIM, `http://localhost:${PROXY_PORT}${url}`]);
};

test('mobile standard audit: iOS Simulator Safari', async () => {
  test.setTimeout(3 * 60 * 60 * 1000);
  const tour = SimTour.build(await auditRoutes(adminClient()), {
    student: credentials.student,
    teacher: credentials.teacher,
    admin: credentials.admin,
  });
  const server = await startAuditProxy({
    port: PROXY_PORT,
    targetPort: TARGET_PORT,
    agentJs: agentScript(),
    onTick: (body) => {
      const action = tour.onTick(body);
      if (process.env.MOBILE_AUDIT_DEBUG)
        console.log(`[tick] ${body.path} -> ${JSON.stringify(action).slice(0, 80)}`);
      return action;
    },
  });
  const watchdog = setInterval(() => {
    const url = tour.stalled(STALL_MS);
    if (url) openInSimulator(url);
    console.log(`[mobile-audit:sim] ${tour.progress}`);
  }, 15_000);
  try {
    openInSimulator('/auth/signout');
    await tour.done;
  } finally {
    clearInterval(watchdog);
    server.close();
  }

  fs.mkdirSync(OUT, { recursive: true });
  for (const role of ['public', 'student', 'teacher', 'admin'] as SimRole[]) {
    const rows = tour.rows.filter((r) => r.role === role);
    fs.writeFileSync(path.join(OUT, `sim-${role}.json`), JSON.stringify(rows, null, 2));
    const measured = rows.filter((r) => r.state === 'measured');
    const count = (v: string): number => measured.filter((r) => r.verdict === v).length;
    console.log(
      `[mobile-audit:sim] ${role}: ${measured.length} measured (Zgodna ${count('Zgodna')}, Częściowo ${count('Częściowo')}, Niezgodna ${count('Niezgodna')}), ` +
        `${rows.filter((r) => r.state === 'redirected').length} redirected, ${rows.filter((r) => r.state === 'error').length} errors`
    );
  }
});

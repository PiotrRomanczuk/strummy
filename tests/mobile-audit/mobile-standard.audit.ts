import fs from 'node:fs';
import path from 'node:path';

import { test } from '../fixtures';
import { adminClient } from '../helpers/seed-ids';
import { measure, verdict, type Measurement } from './measure';
import { auditRoutes, isDashboard, type AuditRoute } from './routes';

/**
 * Mobile standard audit (docs/DESIGN_SYSTEM.md §10). Opens every page of the
 * app at a phone width for each role and writes what it measured to
 * `MOBILE_AUDIT_OUT/<role>.json`. It reads only; it asserts nothing, so the
 * run stays green and the report is the result. Run:
 *
 *   npx playwright test --config=playwright.mobile-audit.config.ts
 */
type Role = 'public' | 'student' | 'teacher' | 'admin';
type Row = {
  role: Role;
  file: string;
  pattern: string;
  url: string | null;
  state: 'measured' | 'redirected' | 'skipped' | 'error';
  finalPath?: string;
  note?: string;
  verdict?: string;
  hard?: string[];
  soft?: string[];
  consoleErrors?: string[];
  measurement?: Measurement;
};

const OUT = path.resolve(process.env.MOBILE_AUDIT_OUT ?? 'mobile-audit-out');
const ROLES: Role[] = ['public', 'student', 'teacher', 'admin'];

async function auditOne(
  page: import('@playwright/test').Page,
  role: Role,
  route: AuditRoute
): Promise<Row> {
  const base = { role, file: route.file, pattern: route.pattern, url: route.url };
  if (!route.url) return { ...base, state: 'skipped', note: 'no row to fill the dynamic segment' };
  const consoleErrors: string[] = [];
  const onConsole = (msg: import('@playwright/test').ConsoleMessage): void => {
    if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
  };
  page.on('console', onConsole);
  try {
    await page.goto(route.url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    const finalPath = new URL(page.url()).pathname;
    if (finalPath !== route.url) return { ...base, state: 'redirected', finalPath, consoleErrors };
    const measurement = await measure(page);
    return {
      ...base,
      state: 'measured',
      finalPath,
      consoleErrors,
      measurement,
      ...verdict(measurement, isDashboard(route)),
    };
  } catch (error) {
    return { ...base, state: 'error', note: (error as Error).message.slice(0, 200), consoleErrors };
  } finally {
    page.off('console', onConsole);
  }
}

for (const role of ROLES) {
  test(`mobile standard audit: ${role}`, async ({ page, loginAs }) => {
    const routes = (await auditRoutes(adminClient())).filter(
      (r) => (role === 'public') !== isDashboard(r)
    );
    if (role !== 'public') await loginAs(role);
    const rows: Row[] = [];
    for (const route of routes) rows.push(await auditOne(page, role, route));
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, `${role}.json`), JSON.stringify(rows, null, 2));
    const measured = rows.filter((r) => r.state === 'measured');
    const count = (v: string): number => measured.filter((r) => r.verdict === v).length;
    console.log(
      `[mobile-audit] ${role}: ${measured.length} measured (Zgodna ${count('Zgodna')}, Częściowo ${count('Częściowo')}, Niezgodna ${count('Niezgodna')}), ` +
        `${rows.filter((r) => r.state === 'redirected').length} redirected, ${rows.filter((r) => r.state === 'skipped').length} skipped, ${rows.filter((r) => r.state === 'error').length} errors`
    );
  });
}

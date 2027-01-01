#!/usr/bin/env tsx
import { config as loadEnv } from 'dotenv';
import { Reporter } from './lib/reporter';

loadEnv({ path: '.env.local' });
loadEnv();

const USAGE = `
strummy verify — backend correctness CLI

Usage:
  npx tsx scripts/verify/index.ts <command> [args]

Commands:
  crud [students|lessons|songs|assignments|all]   Verify CRUD with RLS across 3 roles
  onboarding [email]                              Verify shadow → real user conversion end-to-end
  email <address> [--prod]                        Verify Supabase Auth invite email delivery
  --help, -h                                      Show this message

Examples:
  npx tsx scripts/verify/index.ts crud all
  npx tsx scripts/verify/index.ts crud lessons
  npx tsx scripts/verify/index.ts onboarding test+verify@strummy.app
  npx tsx scripts/verify/index.ts email test+email@strummy.app
  npx tsx scripts/verify/index.ts email you@gmail.com --prod

Env (auto-loaded from .env.local):
  NEXT_PUBLIC_SUPABASE_LOCAL_URL          (required; production URLs are refused)
  SUPABASE_SERVICE_ROLE_KEY               (required)
  NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY     (required)
`.trim();

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;

  if (!command || command === '--help' || command === '-h') {
    console.log(USAGE);
    return 0;
  }

  const reporter = new Reporter();

  try {
    if (command === 'crud') {
      const { runCrud } = await import('./crud/runner');
      await runCrud(reporter, rest[0] || 'all');
    } else if (command === 'onboarding') {
      const { runOnboarding } = await import('./onboarding');
      const email = rest[0] || `verify+${Date.now()}@strummy.test`;
      await runOnboarding(reporter, email);
    } else if (command === 'email') {
      const { runEmail } = await import('./email');
      const prod = rest.includes('--prod');
      const email = rest.filter((a) => !a.startsWith('--'))[0];
      if (!email) {
        console.error('email <address> requires an email argument\n');
        console.log(USAGE);
        return 2;
      }
      await runEmail(reporter, { email, prod });
    } else {
      console.error(`Unknown command: ${command}\n`);
      console.log(USAGE);
      return 2;
    }
  } catch (err) {
    console.error(`\nFatal: ${err instanceof Error ? err.message : err}`);
    return 1;
  }

  reporter.summary();
  return reporter.exitCode();
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);

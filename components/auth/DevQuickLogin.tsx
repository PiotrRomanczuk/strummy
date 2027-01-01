'use client';

import { useTranslations } from 'next-intl';
import { Shield, GraduationCap, User } from 'lucide-react';
import { useDbConnection } from '@/lib/supabase/useDbConnection';
import { Button } from '@/components/ui/button';

// Seeded dev-only accounts (see reference: local Supabase on uwh). These accounts
// exist ONLY in the development database, so shipping the strings is harmless — the
// component also renders nothing unless the app is actually connected to dev.
//
// These MUST match `tests/fixtures/auth.fixture.ts` / `playwright.config.ts`, which
// are the authoritative source for the dev credentials. This component previously
// carried its own single shared `DevTest123!`, which matched none of the three
// accounts (they have per-role passwords) — so every quick-login attempt failed,
// and "fixing" the DB to match it instead silently broke the whole E2E auth suite.
const DEV_ACCOUNTS = [
  {
    role: 'Admin',
    labelKey: 'devRoleAdmin',
    email: 'admin@dev.local',
    password: 'test123_admin',
    Icon: Shield,
  },
  {
    role: 'Teacher',
    labelKey: 'devRoleTeacher',
    email: 'teacher@dev.local',
    password: 'test123_teacher',
    Icon: GraduationCap,
  },
  {
    role: 'Student',
    labelKey: 'devRoleStudent',
    email: 'student@dev.local',
    password: 'test123_student',
    Icon: User,
  },
] as const;

interface DevQuickLoginProps {
  onLogin: (email: string, password: string) => void;
  disabled?: boolean;
}

/** Three one-click role logins, shown only when connected to the dev database. */
export function DevQuickLogin({ onLogin, disabled }: DevQuickLoginProps) {
  const t = useTranslations('Auth');
  const db = useDbConnection();
  if (db?.kind !== 'dev') return null;

  return (
    <div className="mb-4 rounded-lg border border-warning/30 bg-warning/5 p-3">
      <p className="mb-2 text-center text-[0.7rem] font-medium uppercase tracking-wide text-warning">
        {t('devQuickLogin')}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {DEV_ACCOUNTS.map(({ role, labelKey, email, password, Icon }) => (
          <Button
            key={role}
            type="button"
            variant="outline"
            disabled={disabled}
            data-testid={`dev-login-${role.toLowerCase()}`}
            onClick={() => onLogin(email, password)}
            className="flex h-auto flex-col gap-1 border-warning/30 py-2 text-warning hover:bg-warning/10 hover:text-warning"
          >
            <Icon className="h-4 w-4" aria-hidden />
            <span className="text-xs font-medium">{t(labelKey)}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}

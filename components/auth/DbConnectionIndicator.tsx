'use client';

import { useTranslations } from 'next-intl';
import { useDbConnection, type DbKind } from '@/lib/supabase/useDbConnection';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const badgeStyles: Record<DbKind, string> = {
  dev: 'border-warning/40 bg-warning/15 text-warning',
  prod: 'border-success/40 bg-success/15 text-success',
  preview: 'border-primary/40 bg-primary/15 text-primary',
  other: 'border-border bg-muted text-muted-foreground',
};

const dotStyles: Record<DbKind, string> = {
  dev: 'bg-warning',
  prod: 'bg-success',
  preview: 'bg-primary',
  other: 'bg-muted-foreground',
};

/**
 * Shows which Supabase database the app is currently talking to (dev /
 * preview) so a local test session can never be confused with production.
 *
 * Deliberately renders NOTHING when the target is the production DB: that is
 * the normal state for real users, and the badge would print the internal DB
 * tunnel hostname on the public sign-in page.
 */
export function DbConnectionIndicator() {
  const t = useTranslations('Auth');
  const info = useDbConnection();
  if (!info || info.kind === 'prod') return null;

  return (
    <div className="flex min-w-0 justify-center">
      <Badge
        variant="outline"
        className={cn('gap-1.5 px-3 py-1', badgeStyles[info.kind])}
        title={t('dbConnectedTo', { host: info.host })}
        data-testid="db-connection-indicator"
      >
        <span className={cn('h-1.5 w-1.5 rounded-full', dotStyles[info.kind])} aria-hidden />
        {info.label}
        <span className="font-mono text-[0.7rem] opacity-70 max-sm:hidden">{info.host}</span>
      </Badge>
    </div>
  );
}

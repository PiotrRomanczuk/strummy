import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';

type Props = {
  title: string;
  subtitle?: string;
  /** Extra line under the subtitle (build date, file path…). */
  children?: ReactNode;
};

/** "Local only": Lab data is private and never exists on production. */
export function LabLocalBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-[var(--gold-2)]">
      {label}
    </span>
  );
}

/** Title of a Lab page with the "Local only" mark beside it. */
export async function LabHeader({ title, subtitle, children }: Props) {
  const t = await getTranslations('Lab');
  return (
    <header className="space-y-1">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <LabLocalBadge label={t('localOnly')} />
      </div>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      {children}
    </header>
  );
}

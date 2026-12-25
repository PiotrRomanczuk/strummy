'use client';

import { useState, useTransition, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { disconnectGoogle } from '@/app/dashboard/calendar-actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SettingsCard } from './Settings.Card';

interface IntegrationsSectionProps {
  isGoogleConnected: boolean;
  /** Pending Google sync conflicts; omitted or null shows no link. */
  pendingConflictsCount?: number | null;
  /** "Connect" is offered for Google (dormant integration, #3738). Default on. */
  canConnectGoogle?: boolean;
}

type CardProps = {
  name: string;
  kind: string;
  desc: string;
  /** Mark shown in the tile; the brand colour lives only here. */
  glyph: string;
  glyphClassName: string;
  detail: string;
  /** State badge, if the integration has one. */
  badge?: ReactNode;
  action?: ReactNode;
  error?: string | null;
};

/** One integration (design v2 3a): mark, kind + name, state badge, description, detail line, action. */
const IntegrationCard = ({
  name,
  kind,
  desc,
  glyph,
  glyphClassName,
  detail,
  badge,
  action,
  error,
}: CardProps) => (
  <SettingsCard className="p-[18px]">
    <div className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`grid size-9 shrink-0 place-items-center rounded-[9px] border border-[var(--rule)] bg-[var(--paper)] font-[family-name:var(--mono)] text-[13px] font-semibold ${glyphClassName}`}
      >
        {glyph}
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-[family-name:var(--mono)] text-[11px] tracking-[0.12em] text-[var(--ink-4)] uppercase">
          {kind}
        </div>
        <div className="text-[15px] font-medium text-[var(--ink)]">{name}</div>
      </div>
      {badge}
    </div>
    <p className="m-0 my-3 text-[13px] leading-relaxed text-[var(--ink-3)]">{desc}</p>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">{detail}</span>
      {action}
    </div>
    {error && (
      <Alert variant="destructive" className="mt-3">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )}
  </SettingsCard>
);

/** Settings · Integrations — the services Strummy actually talks to. */
export function IntegrationsSection({
  isGoogleConnected,
  pendingConflictsCount,
  canConnectGoogle = true,
}: IntegrationsSectionProps) {
  const t = useTranslations('Settings');
  const tc = useTranslations('Calendar');
  const router = useRouter();
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDisconnecting, startDisconnect] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleConnect = () => {
    setIsConnecting(true);
    router.push('/api/auth/google');
  };

  const handleDisconnect = () => {
    setError(null);
    startDisconnect(async () => {
      const result = await disconnectGoogle();
      if (result.success) router.refresh();
      else setError(result.error ?? tc('disconnectFailed'));
    });
  };

  const googleAction = isGoogleConnected ? (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={handleDisconnect}
      disabled={isDisconnecting}
    >
      {isDisconnecting ? tc('disconnecting') : t('disconnect')}
    </Button>
  ) : !canConnectGoogle ? undefined : (
    <Button
      type="button"
      size="sm"
      onClick={handleConnect}
      disabled={isConnecting}
      aria-label={isConnecting ? undefined : tc('connectButton')}
    >
      {isConnecting ? tc('connecting') : t('connect')}
    </Button>
  );

  return (
    <div>
      <div className="grid grid-cols-1 gap-4 min-[860px]:grid-cols-2">
        <IntegrationCard
          name={tc('googleCalendarTitle')}
          kind={t('googleKind')}
          desc={t('googleDesc')}
          glyph="31"
          glyphClassName="text-[var(--ink-3)]"
          detail={isGoogleConnected ? t('googleDetailOn') : t('googleDetailOff')}
          badge={
            isGoogleConnected ? (
              <Badge variant="completed">{t('statusConnected')}</Badge>
            ) : undefined
          }
          action={googleAction}
          error={error}
        />
        <IntegrationCard
          name="Spotify"
          kind={t('spotifyKind')}
          desc={t('spotifyDesc')}
          glyph="♪"
          glyphClassName="text-[var(--ink-3)]"
          detail={t('spotifyDetail')}
          badge={<Badge variant="outline">{t('statusBuiltIn')}</Badge>}
        />
      </div>
      {isGoogleConnected && pendingConflictsCount ? (
        <Link
          href="/dashboard/calendar/conflicts"
          className="mt-3 inline-block text-sm font-medium text-warning underline-offset-4 hover:underline dark:text-warning"
        >
          {tc('pendingConflicts', { count: pendingConflictsCount })}
        </Link>
      ) : null}
    </div>
  );
}

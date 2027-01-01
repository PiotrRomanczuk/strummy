'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { disconnectGoogle } from '@/app/dashboard/calendar-actions';
import { Button } from '@/components/ui/button';

import { CalendarWebhookControl } from './CalendarWebhookControl';

const PILL = 'rounded-full px-2 py-0.5 text-[11px]';

function NotConnected({ canConnect }: { canConnect: boolean }) {
  const t = useTranslations('Calendar');
  const router = useRouter();
  const [isConnecting, setIsConnecting] = useState(false);
  return (
    <div className="border-t border-dashed border-[var(--rule)] px-4 py-3.5">
      <div className="flex items-center gap-2">
        <b className="text-sm font-semibold text-[var(--ink)]">{t('googleCalendarTitle')}</b>
        <span className={`${PILL} bg-[var(--rule-2)] text-[var(--ink-3)]`}>
          {t('notConnectedStatus')}
        </span>
      </div>
      <p className="m-0 mt-1 text-[13px] text-[var(--ink-3)]">
        {t(canConnect ? 'googleNotConnectedHint' : 'googleConnectUnavailable')}
      </p>
      {canConnect && (
        <Button
          size="sm"
          className="mt-3"
          disabled={isConnecting}
          onClick={() => {
            setIsConnecting(true);
            router.push('/api/auth/google');
          }}
        >
          {isConnecting ? t('connecting') : t('connectButton')}
        </Button>
      )}
    </div>
  );
}

function Connected({ isWebhookEnabled }: { isWebhookEnabled: boolean }) {
  const t = useTranslations('Calendar');
  const router = useRouter();
  const [isDisconnecting, startDisconnect] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const disconnect = () => {
    setError(null);
    startDisconnect(async () => {
      const result = await disconnectGoogle();
      if (result.success) router.refresh();
      else setError(result.error ?? t('disconnectFailed'));
    });
  };

  return (
    <div className="space-y-3 border-t border-[var(--rule-2)] px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <b className="text-sm font-semibold text-[var(--ink)]">{t('googleCalendarTitle')}</b>
        <span
          className={`${PILL} bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]`}
        >
          {t('connectedStatus')}
        </span>
      </div>
      <CalendarWebhookControl initialEnabled={isWebhookEnabled} />
      <Button
        variant="destructive-outline"
        size="sm"
        onClick={disconnect}
        disabled={isDisconnecting}
      >
        {isDisconnecting ? t('disconnecting') : t('disconnectButton')}
      </Button>
      {error && (
        <p role="alert" className="m-0 text-[13px] text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The Google Calendar row: not connected → connect (when offered, #3738);
 * connected → sync switch and disconnect.
 */
export const CalendarIntegrationsGoogle = ({
  isConnected,
  isWebhookEnabled = false,
  canConnect = true,
}: {
  isConnected: boolean;
  isWebhookEnabled?: boolean;
  canConnect?: boolean;
}) =>
  isConnected ? (
    <Connected isWebhookEnabled={isWebhookEnabled} />
  ) : (
    <NotConnected canConnect={canConnect} />
  );

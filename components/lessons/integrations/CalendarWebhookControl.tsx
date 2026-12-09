'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { enableCalendarWebhook } from '@/app/actions/calendar-webhook';
import { Switch } from '@/components/ui/switch';

/** "Real-time sync" switch of the connected Google row. Turning it on registers the webhook. */
export function CalendarWebhookControl({ initialEnabled = false }: { initialEnabled?: boolean }) {
  const t = useTranslations('Calendar');
  const tToast = useTranslations('Toasts');
  const [isLoading, setIsLoading] = useState(false);
  const [isEnabled, setIsEnabled] = useState(initialEnabled);
  const [error, setError] = useState<string | null>(null);

  const handleEnable = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await enableCalendarWebhook();
      if (result.success) {
        setIsEnabled(true);
        toast.success(tToast('calendarSyncEnabled'));
        return;
      }
      const msg = result.error || tToast('calendarSyncEnableFailed');
      toast.error(msg);
      if (msg.includes('Google integration not found')) setError(t('webhookNotConnected'));
    } catch {
      toast.error(tToast('calendarSyncError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="calendar-webhook-switch" className="text-[13px] text-[var(--ink)]">
          {t('webhookTitle')}
        </label>
        <Switch
          id="calendar-webhook-switch"
          checked={isEnabled}
          disabled={isLoading || isEnabled}
          onCheckedChange={(on) => on && handleEnable()}
        />
      </div>
      {error && (
        <p role="alert" className="m-0 mt-1.5 text-[13px] text-[var(--danger)]">
          {error}{' '}
          <Link href="/dashboard/settings" className="text-[var(--gold-ink)] underline">
            {t('webhookConnectLink')}
          </Link>
        </p>
      )}
    </div>
  );
}

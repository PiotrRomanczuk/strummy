'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { CalendarIntegrationsGoogle } from './CalendarIntegrations.Google';
import { HistoricalCalendarSync } from './HistoricalCalendarSync';

const ROW = 'flex items-center justify-between gap-3 border-t border-[var(--rule-2)] px-4 py-3.5';
const LINK = 'text-[13px] font-medium text-[var(--gold-ink)] no-underline hover:underline';

function ImportRow() {
  const t = useTranslations('Calendar');
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="border-t border-[var(--rule-2)]">
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <b className="text-sm font-semibold text-[var(--ink)]">{t('importRowTitle')}</b>
          <p className="m-0 text-[13px] text-[var(--ink-3)]">{t('importRowHint')}</p>
        </div>
        <Button
          variant="link"
          size="sm"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
          className="shrink-0"
        >
          {isOpen ? t('importClose') : t('importOpen')}
        </Button>
      </div>
      {isOpen && (
        <div className="px-4 pb-4">
          <HistoricalCalendarSync />
        </div>
      )}
    </div>
  );
}

function ConflictsRow({ count }: { count: number | null }) {
  const t = useTranslations('Calendar');
  return (
    <div className={ROW}>
      <b className="text-sm font-semibold text-[var(--ink)]">
        {t('conflictsLink')}
        {count ? (
          <span
            data-testid="pending-conflicts"
            aria-label={t('pendingConflicts', { count })}
            className="ml-2 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning dark:text-warning"
          >
            {count}
          </span>
        ) : null}
      </b>
      <Link href="/dashboard/calendar/conflicts" className={LINK}>
        {t('conflictsOpen')}
      </Link>
    </div>
  );
}

/**
 * One "Integrations" card for the calendar page (design v2, 1a/1b): Google
 * Calendar, the sync-conflicts entry, the collapsible history import, Spotify.
 */
export function CalendarIntegrations({
  isGoogleConnected,
  pendingConflictsCount = null,
  isWebhookEnabled = false,
  canConnectGoogle = true,
}: {
  isGoogleConnected: boolean;
  /** "Connect Google Calendar" is offered (dormant integration, #3738). */
  canConnectGoogle?: boolean;
  /** Sync conflicts waiting for review; null when they were not counted. */
  pendingConflictsCount?: number | null;
  /** A real-time sync channel is already active, so the switch starts on. */
  isWebhookEnabled?: boolean;
}) {
  const t = useTranslations('Calendar');
  const tSettings = useTranslations('Settings');

  return (
    <section
      data-testid="calendar-integrations"
      className="overflow-hidden rounded-[14px] border border-[var(--rule)] bg-[var(--card)]"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <h2 className="m-0 text-[15px] font-semibold text-[var(--ink)]">
          {t('integrationsTitle')}
        </h2>
        <Link href="/dashboard/settings" className={LINK}>
          {t('settingsLink')}
        </Link>
      </div>
      <CalendarIntegrationsGoogle
        isConnected={isGoogleConnected}
        isWebhookEnabled={isWebhookEnabled}
        canConnect={canConnectGoogle}
      />
      {isGoogleConnected && (
        <>
          <ConflictsRow count={pendingConflictsCount} />
          <ImportRow />
        </>
      )}
      <div className={ROW}>
        <b className="text-sm font-semibold text-[var(--ink)]">Spotify</b>
        <span className="rounded-full bg-[var(--rule-2)] px-2 py-0.5 text-[11px] text-[var(--ink-3)]">
          {tSettings('statusBuiltIn')}
        </span>
      </div>
    </section>
  );
}

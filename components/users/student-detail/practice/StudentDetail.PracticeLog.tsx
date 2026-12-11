'use client';

import { useLocale, useTranslations } from 'next-intl';

import type { PracticeSessionRow } from '@/lib/services/student-health-queries';
import { formatMinutes } from '../student-detail.shared';
import { TAB_ROW_CLASS, TabCard, TabEmpty, formatShortDate } from '../StudentDetail.Section';

type Props = { sessions: PracticeSessionRow[] };

/** Practice log, design v2 1c: date · song (or free practice) · note · minutes. */
export const PracticeLogCard = ({ sessions }: Props) => {
  const t = useTranslations('Users');
  const locale = useLocale();

  return (
    <TabCard title={t('detailPracticeLogEyebrow')} subtitle={t('detailPracticeLogTitle')}>
      {sessions.length === 0 ? (
        <TabEmpty>{t('detailPracticeLogEmpty')}</TabEmpty>
      ) : (
        <div>
          {sessions.map((session) => (
            <div key={session.id} className={`${TAB_ROW_CLASS} items-start`}>
              <span className="w-16 shrink-0 pt-0.5 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
                {formatShortDate(session.createdAt, locale)}
              </span>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-sm ${
                    session.songTitle
                      ? 'font-[family-name:var(--serif)] italic text-[var(--ink)]'
                      : 'text-[var(--ink)]'
                  }`}
                >
                  {session.songTitle ?? t('detailPracticeLogFreePracticeFallback')}
                </div>
                {session.notes && (
                  <div className="mt-0.5 break-words text-[13px] text-[var(--ink-4)]">
                    {session.notes}
                  </div>
                )}
              </div>
              <span className="shrink-0 font-[family-name:var(--mono)] text-[13px] font-medium text-[var(--ink-2)]">
                {formatMinutes(session.durationMinutes)}
              </span>
            </div>
          ))}
        </div>
      )}
    </TabCard>
  );
};

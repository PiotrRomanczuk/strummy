'use client';

import { useLocale, useTranslations } from 'next-intl';

import type { LedgerEntry } from '@/lib/services/billing/student-billing.helpers';

import { BillingCard, BillingCardHead } from './StudentDetail.Billing.Card';
import { StudentBillingCorrection } from './StudentDetail.Billing.Correction';

type Props = { ledger: LedgerEntry[]; studentId: string };

/** The teacher's view of a student's balance history: reason tag, description, signed delta. */
export const StudentBillingLedger = ({ ledger, studentId }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale);

  const describe = (entry: LedgerEntry): string | null => {
    if (entry.reason === 'lesson' && entry.lessonAt) {
      return t(entry.isAbsence ? 'ledgerAbsence' : 'ledgerLesson', { date: date(entry.lessonAt) });
    }
    if (entry.reason === 'purchase' && entry.purchaseDescription) {
      return t('ledgerPurchase', { name: entry.purchaseDescription });
    }
    // A refund or an expiry: the tag says which, the text says of what.
    return entry.purchaseDescription ?? entry.note;
  };

  return (
    <BillingCard>
      <BillingCardHead title={t('ledgerTitle')} />
      <StudentBillingCorrection studentId={studentId} />
      {ledger.length === 0 ? (
        <p className="px-4 py-5 text-sm text-[var(--ink-3)]">{t('ledgerEmpty')}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-[var(--rule-2)] p-0">
          {ledger.map((entry) => (
            <li
              key={entry.id}
              className="flex items-center gap-3 px-4 py-3 md:px-[18px]"
              data-testid="ledger-row"
            >
              <span className="shrink-0 rounded-[5px] bg-[var(--rule-2)] px-[7px] py-0.5 font-[family-name:var(--mono)] text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--ink-3)]">
                {t(`ledgerReason.${entry.reason}`)}
              </span>
              <span className="min-w-0 flex-1 text-sm text-[var(--ink-2)]">{describe(entry)}</span>
              <span
                className={`shrink-0 font-[family-name:var(--mono)] text-sm font-medium tabular-nums ${
                  entry.delta > 0 ? 'text-[var(--success)]' : 'text-[var(--danger)]'
                }`}
              >
                {entry.delta > 0 ? `+${entry.delta}` : `−${-entry.delta}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </BillingCard>
  );
};

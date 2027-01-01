import { useLocale, useTranslations } from 'next-intl';

import { formatBillingDay } from '@/lib/services/billing/billing-dates';

import { BillingBalance } from '../BillingBalance';
import { BILLING_CARD, BILLING_EYEBROW } from './family-billing.styles';

type Props = {
  balance: number;
  /** The first day on which unused lessons will be lost; null: none will. */
  expiresOn: string | null;
};

/** Lessons left (and until when), none, or owed — with the explanation when owed. */
export const FamilyBillingBalance = ({ balance, expiresOn }: Props) => {
  const t = useTranslations('Billing');
  const locale = useLocale();

  return (
    <section className={`${BILLING_CARD} px-5 py-[18px]`}>
      <p className={`m-0 ${BILLING_EYEBROW}`}>{t('familyBalanceEyebrow')}</p>
      <BillingBalance balance={balance} className="mt-1 text-[28px] sm:text-[34px]" />
      {balance > 0 && expiresOn && (
        <p className="m-0 mt-2 text-sm text-[var(--ink-3)]">
          {t('familyValidUntil', { date: formatBillingDay(expiresOn, locale) })}
        </p>
      )}
      {balance < 0 && <p className="m-0 mt-2 text-sm text-[var(--ink-3)]">{t('familyDueHint')}</p>}
    </section>
  );
};

import { useTranslations } from 'next-intl';

import { BillingBalance } from '../BillingBalance';
import { BILLING_CARD, BILLING_EYEBROW } from './family-billing.styles';

type Props = { balance: number };

/** Lessons left, none, or owed — with the explanation when owed. */
export const FamilyBillingBalance = ({ balance }: Props) => {
  const t = useTranslations('Billing');

  return (
    <section className={`${BILLING_CARD} px-5 py-[18px]`}>
      <p className={`m-0 ${BILLING_EYEBROW}`}>{t('familyBalanceEyebrow')}</p>
      <BillingBalance balance={balance} className="mt-1 text-[28px] sm:text-[34px]" />
      {balance < 0 && <p className="m-0 mt-2 text-sm text-[var(--ink-3)]">{t('familyDueHint')}</p>}
    </section>
  );
};

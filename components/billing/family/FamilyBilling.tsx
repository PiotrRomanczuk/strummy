import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import type { FamilyBilling as FamilyBillingData } from '@/lib/services/billing/family-billing-queries';
import { openPurchases } from '@/lib/services/billing/family-billing.helpers';

import { BillingLedgerList } from '../BillingLedgerList';
import { FamilyBillingBalance } from './FamilyBilling.Balance';
import { FamilyBillingCard } from './FamilyBilling.Card';
import { FamilyBillingDue } from './FamilyBilling.Due';
import { FamilyBillingPriceList } from './FamilyBilling.PriceList';
import { BILLING_CARD } from './family-billing.styles';

type Props = { billing: FamilyBillingData };

/**
 * A student's — or a parent's — billing: lessons left or owed, packages to pay,
 * the price list and every change to the balance. Read-only; the teacher sells
 * packages and records payments.
 */
export const FamilyBilling = ({ billing }: Props) => {
  const t = useTranslations('Billing');

  if (!billing.hasActivity && billing.priceList.length === 0) {
    return (
      <div className={`${BILLING_CARD} max-w-3xl`} data-testid="family-billing-empty">
        <EmptyState title={t('familyEmptyTitle')} description={t('familyEmpty')} />
      </div>
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-3" data-testid="family-billing">
      <FamilyBillingBalance balance={billing.balance} />
      <FamilyBillingDue open={openPurchases(billing.purchases)} />
      <FamilyBillingPriceList priceList={billing.priceList} />
      <FamilyBillingCard title={t('ledgerEyebrow')} aside={t('ledgerTitle')}>
        <BillingLedgerList ledger={billing.ledger} emptyNote={t('ledgerEmpty')} />
      </FamilyBillingCard>
    </div>
  );
};

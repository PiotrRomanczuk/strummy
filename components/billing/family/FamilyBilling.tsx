import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import type {
  FamilyBilling as FamilyBillingData,
  TeacherAccount,
} from '@/lib/services/billing/family-billing-queries';
import { warsawToday } from '@/lib/services/billing/billing-dates';
import { openPurchases } from '@/lib/services/billing/family-billing.helpers';
import { nextToExpire } from '@/lib/services/billing/student-billing.helpers';

import { BillingLedgerList } from '../BillingLedgerList';
import { FamilyBillingBalance } from './FamilyBilling.Balance';
import { FamilyBillingCard } from './FamilyBilling.Card';
import { FamilyBillingDue } from './FamilyBilling.Due';
import { FamilyBillingPriceList } from './FamilyBilling.PriceList';
import { BILLING_CARD } from './family-billing.styles';

type Props = { billing: FamilyBillingData };

/** An account with something to show: a teacher who does not use billing has neither. */
const isUsed = (account: TeacherAccount) => account.hasActivity || account.priceList.length > 0;

/**
 * A student's — or a parent's — billing: lessons left or owed, packages to pay,
 * the price list and every change to the balance. One section per teacher, named
 * when there are several. Read-only; the teacher sells packages and records
 * payments.
 */
export const FamilyBilling = ({ billing }: Props) => {
  const t = useTranslations('Billing');
  const accounts = billing.accounts.filter(isUsed);

  if (accounts.length === 0) {
    return (
      <div className={`${BILLING_CARD} max-w-3xl`} data-testid="family-billing-empty">
        <EmptyState title={t('familyEmptyTitle')} description={t('familyEmpty')} />
      </div>
    );
  }

  return (
    <div className="flex max-w-3xl flex-col gap-8" data-testid="family-billing">
      {accounts.map((account) => (
        <FamilyBillingAccount
          key={account.teacherId}
          account={account}
          heading={accounts.length > 1 ? (account.teacherName ?? t('familyTeacher')) : null}
        />
      ))}
    </div>
  );
};

type AccountProps = { account: TeacherAccount; heading: string | null };

const FamilyBillingAccount = ({ account, heading }: AccountProps) => {
  const t = useTranslations('Billing');

  return (
    <div className="flex flex-col gap-3" data-testid="family-billing-account">
      {heading && <p className="m-0 text-lg font-semibold">{heading}</p>}
      <FamilyBillingBalance
        balance={account.balance}
        expiresOn={nextToExpire(account.purchases, warsawToday(new Date()))}
      />
      <FamilyBillingDue
        open={openPurchases(account.purchases)}
        transferInstructions={account.transferInstructions}
      />
      <FamilyBillingPriceList priceList={account.priceList} />
      <FamilyBillingCard title={t('ledgerEyebrow')} aside={t('ledgerTitle')}>
        <BillingLedgerList ledger={account.ledger} emptyNote={t('ledgerEmpty')} />
      </FamilyBillingCard>
    </div>
  );
};

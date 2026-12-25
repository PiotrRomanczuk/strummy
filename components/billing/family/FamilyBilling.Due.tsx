import { Fragment, useId, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import {
  DataList,
  DataListActionCell,
  DataListCell,
  DataListRow,
  DataListTitle,
  type DataListColumn,
} from '@/components/shared/DataList';
import { Button } from '@/components/ui/button';
import { formatBillingDay } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';

import { FamilyBillingCard } from './FamilyBilling.Card';

type Translate = ReturnType<typeof useTranslations>;
type CellContext = {
  purchase: StudentPurchase;
  t: Translate;
  locale: string;
  hasTransferDetails: boolean;
};

type DueColumn = {
  id: string;
  /** Key of the `Billing` message holding the header label; empty for an unlabelled column. */
  labelKey: string;
  /** Grid track of this column. */
  width: string;
  align?: DataListColumn['align'];
  cell: (ctx: CellContext) => ReactNode;
};

/** Pay link (opens a new tab) or the "pay offline" note while no link exists. */
const PayCell = ({ purchase, t, hasTransferDetails }: CellContext) => {
  const newTabId = useId();
  if (!purchase.paymentUrl) {
    return (
      <span className="text-[13px] text-[var(--ink-4)]">
        {t(hasTransferDetails ? 'familyPayTransfer' : 'familyPayOffline')}
      </span>
    );
  }
  return (
    <>
      <Button asChild size="sm" className="w-full sm:w-auto">
        <a
          href={purchase.paymentUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-describedby={newTabId}
        >
          {t('familyPay')}
          <span aria-hidden="true"> ↗</span>
        </a>
      </Button>
      <span id={newTabId} className="sr-only">
        {t('familyPayNewTab')}
      </span>
    </>
  );
};

/**
 * The columns of the due list, left to right. To add one, add an entry here:
 * header, grid template and cells all follow.
 */
const DUE_COLUMNS: DueColumn[] = [
  {
    id: 'package',
    labelKey: 'familyColPackage',
    width: '1fr',
    cell: ({ purchase, t }) => (
      <DataListTitle isWrapped>
        {purchase.description} · {t('packageLessons', { count: purchase.lessonCount })}
      </DataListTitle>
    ),
  },
  {
    id: 'amount',
    labelKey: 'familyColAmount',
    width: '110px',
    align: 'right',
    cell: ({ purchase, locale }) => (
      <DataListCell align="right">{formatPln(purchase.amountCents, locale)}</DataListCell>
    ),
  },
  {
    id: 'due',
    labelKey: 'familyColDue',
    width: '130px',
    cell: ({ purchase, locale }) => (
      <DataListCell>{purchase.dueOn ? formatBillingDay(purchase.dueOn, locale) : '—'}</DataListCell>
    ),
  },
  {
    id: 'invoice',
    labelKey: 'familyColInvoice',
    width: '140px',
    cell: ({ purchase }) => <DataListCell>{purchase.invoiceNumber ?? '—'}</DataListCell>,
  },
  {
    id: 'pay',
    labelKey: '',
    width: '190px',
    align: 'right',
    cell: (ctx) => (
      <DataListActionCell>
        <PayCell {...ctx} />
      </DataListActionCell>
    ),
  },
];

const DUE_TEMPLATE = DUE_COLUMNS.map((c) => c.width).join(' ');

type DueRowProps = { purchase: StudentPurchase; hasTransferDetails: boolean };

const DueRow = ({ purchase, hasTransferDetails }: DueRowProps) => {
  const t = useTranslations('Billing');
  const locale = useLocale();
  const ctx: CellContext = { purchase, t, locale, hasTransferDetails };
  const mobileMeta = [
    formatPln(purchase.amountCents, locale),
    purchase.dueOn && t('dueOn', { date: formatBillingDay(purchase.dueOn, locale) }),
    purchase.invoiceNumber && t('invoiceNumber', { number: purchase.invoiceNumber }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <DataListRow
      template={DUE_TEMPLATE}
      mobileMeta={mobileMeta}
      testId="family-open-purchase"
      dense
    >
      {DUE_COLUMNS.map((c) => (
        <Fragment key={c.id}>{c.cell(ctx)}</Fragment>
      ))}
    </DataListRow>
  );
};

type Props = { open: StudentPurchase[]; transferInstructions?: string | null };

const TransferDetails = ({ instructions }: { instructions: string }) => {
  const t = useTranslations('Billing');
  return (
    <div className="pt-2.5 text-sm" data-testid="family-transfer-details">
      <p className="m-0 font-semibold">{t('familyTransferTitle')}</p>
      <p className="m-0 mt-1 whitespace-pre-line break-words text-[var(--ink-2)]">{instructions}</p>
    </div>
  );
};

/** Packages issued and not paid yet: amount, due date and — once inFakt issues one — a pay link. */
export const FamilyBillingDue = ({ open, transferInstructions = null }: Props) => {
  const t = useTranslations('Billing');
  if (open.length === 0) return null;

  const columns: DataListColumn[] = DUE_COLUMNS.map((c) => ({
    label: c.labelKey ? t(c.labelKey) : '',
    align: c.align,
  }));

  return (
    <FamilyBillingCard title={t('familyOpenEyebrow')} aside={t('familyOpenTitle')} isFlush>
      <DataList columns={columns} template={DUE_TEMPLATE} dense>
        {open.map((purchase) => (
          <DueRow
            key={purchase.id}
            purchase={purchase}
            hasTransferDetails={transferInstructions !== null}
          />
        ))}
      </DataList>
      {transferInstructions && <TransferDetails instructions={transferInstructions} />}
    </FamilyBillingCard>
  );
};

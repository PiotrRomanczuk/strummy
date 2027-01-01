/**
 * Component tests: the student card's "Rozliczenia" tab (design v2 1d), in Polish.
 *
 * @see components/users/student-detail/billing/StudentDetail.Billing.tsx
 */

import React from 'react';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import type { StudentBilling } from '@/lib/services/billing/student-billing-queries';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { createPackagePurchase } from '@/app/actions/billing-purchases';

import { StudentDetailBilling } from './StudentDetail.Billing';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/billing-purchases', () => ({
  createPackagePurchase: jest.fn(),
  markPackagePurchasePaid: jest.fn(),
  cancelPackagePurchase: jest.fn(),
}));
jest.mock('@/app/actions/billing-corrections', () => ({
  undoPackagePayment: jest.fn(),
  refundPackagePurchase: jest.fn(),
  correctLessonBalance: jest.fn(),
}));
jest.mock('@/app/actions/billing-invoices', () => ({
  saveBillingCustomer: jest.fn(),
  retryPurchaseInvoice: jest.fn(),
}));

const PURCHASE = (status: StudentPurchase['status']): StudentPurchase => ({
  id: `pu-${status}`,
  kind: 'package',
  description: 'Karnet 4 lekcje',
  lessonCount: 4,
  amountCents: 48000,
  status,
  paymentMethod: null,
  paymentUrl: null,
  invoiceStatus: 'skipped',
  invoiceNumber: null,
  invoiceError: null,
  createdAt: '2026-12-01T10:00:00Z',
  dueOn: '2026-12-08',
  paidAt: status === 'paid' || status === 'refunded' ? '2026-12-02T10:00:00Z' : null,
  refundedCents: status === 'refunded' ? 24000 : null,
  validDays: null,
  expiresOn: null,
});

const BILLING = (over: Partial<StudentBilling> = {}): StudentBilling => ({
  hasLoadError: false,
  balance: 3,
  isCounting: true,
  purchases: [],
  ledger: [],
  firstLessonPriceCents: null,
  packages: [{ id: 'p1', name: 'Karnet 4 lekcje', lessonCount: 4, priceCents: 48000 }],
  buyer: {
    isInvoicingEnabled: false,
    isParent: false,
    hasBuyer: false,
    firstName: '',
    lastName: '',
  },
  ...over,
});

const renderBilling = (billing: StudentBilling) =>
  renderPolish(<StudentDetailBilling studentId="s1" billing={billing} />);

describe('StudentDetailBilling (design v2 1d)', () => {
  it.each([
    [1, 'Została 1 lekcja'],
    [3, 'Zostały 3 lekcje'],
    [5, 'Zostało 5 lekcji'],
    [0, 'Brak opłaconych lekcji'],
    [-2, '2 lekcje do zapłaty'],
  ])('describes a balance of %i as "%s"', (balance, text) => {
    renderBilling(BILLING({ balance }));
    expect(screen.getByTestId('student-billing-balance')).toHaveTextContent(text);
  });

  it('shows the due balance in the danger colour, a credit not', () => {
    const { unmount } = renderBilling(BILLING({ balance: -1 }));
    expect(screen.getByTestId('student-billing-balance')).toHaveClass('text-[var(--danger)]');
    unmount();
    renderBilling(BILLING({ balance: 2 }));
    expect(screen.getByTestId('student-billing-balance')).not.toHaveClass('text-[var(--danger)]');
  });

  it('labels the three purchase statuses', () => {
    renderBilling(
      BILLING({ purchases: [PURCHASE('pending'), PURCHASE('paid'), PURCHASE('cancelled')] })
    );
    const rows = screen.getAllByTestId('purchase-row');
    expect(within(rows[0]).getByText('Do zapłaty')).toHaveAttribute('data-status', 'pending');
    expect(within(rows[1]).getByText('Opłacony')).toHaveAttribute('data-status', 'paid');
    expect(within(rows[2]).getByText('Anulowany')).toHaveAttribute('data-status', 'cancelled');
  });

  it('offers payment and withdrawal only for a package still to be paid', () => {
    renderBilling(BILLING({ purchases: [PURCHASE('pending'), PURCHASE('paid')] }));
    const [pending, paid] = screen.getAllByTestId('purchase-row');
    expect(within(pending).getByTestId('purchase-mark-paid')).toHaveTextContent('Wpłata');
    expect(within(pending).getByTestId('purchase-cancel')).toHaveTextContent('Anuluj');
    expect(within(pending).getByLabelText('Forma wpłaty')).toBeInTheDocument();
    expect(within(paid).queryByTestId('purchase-mark-paid')).not.toBeInTheDocument();
  });

  it('says how long a package can be used: from the payment, until a day, or no longer', () => {
    const limited = { validDays: 60 };
    renderBilling(
      BILLING({
        purchases: [
          { ...PURCHASE('pending'), ...limited },
          { ...PURCHASE('paid'), ...limited, id: 'a', expiresOn: '2999-01-15' },
          { ...PURCHASE('paid'), ...limited, id: 'b', expiresOn: '2020-01-15' },
        ],
      })
    );
    const [pending, valid, expired] = screen.getAllByTestId('purchase-row');
    expect(pending).toHaveTextContent('ważny 60 dni od wpłaty');
    expect(within(pending).queryByRole('button', { name: 'Zmień ważność' })).toBeNull();
    expect(valid).toHaveTextContent('ważny do 15.01.2999');
    expect(within(valid).getByRole('button', { name: 'Zmień ważność' })).toBeInTheDocument();
    expect(expired).toHaveTextContent('ważny był do 15.01.2020');
  });

  it('signs the ledger deltas and tags the reason', () => {
    renderBilling(
      BILLING({
        ledger: [
          {
            id: 'e1',
            delta: -1,
            reason: 'lesson',
            createdAt: '2026-12-01T10:00:00Z',
            lessonAt: '2026-12-01T09:00:00Z',
            purchaseDescription: null,
            note: null,
          },
          {
            id: 'e2',
            delta: 4,
            reason: 'purchase',
            createdAt: '2026-12-02T10:00:00Z',
            lessonAt: null,
            purchaseDescription: 'Karnet 4 lekcje',
            note: null,
          },
          {
            id: 'e3',
            delta: -1,
            reason: 'lesson',
            createdAt: '2026-12-03T10:00:00Z',
            lessonAt: '2026-12-03T09:00:00Z',
            isAbsence: true,
            purchaseDescription: null,
            note: null,
          },
        ],
      })
    );
    const [lesson, purchase, absence] = screen.getAllByTestId('ledger-row');
    expect(absence).toHaveTextContent('Nieobecność 3.12.2026, policzona');
    expect(lesson).toHaveTextContent('Lekcja');
    expect(lesson).toHaveTextContent('−1');
    expect(purchase).toHaveTextContent('Opłacone: Karnet 4 lekcje');
    expect(purchase).toHaveTextContent('+4');
  });

  it('offers the first lesson first to a new buyer, and sells it by its own key', async () => {
    (createPackagePurchase as jest.Mock).mockResolvedValue({ purchaseId: 'x' });
    renderBilling(BILLING({ firstLessonPriceCents: 9900 }));
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options[0]).toMatch(/Pierwsza lekcja \(osobno\) · 99,00\s*zł/);
    await userEvent.click(screen.getByRole('button', { name: 'Wystaw pierwszą lekcję' }));
    expect(createPackagePurchase).toHaveBeenCalledWith({
      studentId: 's1',
      packageId: 'first_lesson',
    });
  });

  it('puts the first lesson last once something was sold, and hides it without a price', () => {
    const { unmount } = renderBilling(
      BILLING({ firstLessonPriceCents: 9900, purchases: [PURCHASE('paid')] })
    );
    expect(screen.getByTestId('sell-package')).toHaveTextContent('Wystaw karnet');
    unmount();
    renderBilling(BILLING());
    expect(screen.queryByText(/Pierwsza lekcja/)).not.toBeInTheDocument();
  });

  it('shows the existing empty messages', () => {
    renderBilling(BILLING({ packages: [], isCounting: false }));
    expect(screen.getByText('Ten uczeń nie ma jeszcze karnetu.')).toBeInTheDocument();
    expect(screen.getByText('Saldo jeszcze się nie zmieniło.')).toBeInTheDocument();
    expect(screen.getByText(/Cennik jest pusty\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dodaj karnet w ustawieniach' })).toHaveAttribute(
      'href',
      '/dashboard/settings?tab=billing'
    );
    expect(screen.getByText(/Odbyte lekcje nie są jeszcze rozliczane/)).toBeInTheDocument();
  });

  it('asks for the invoice buyer only when inFakt is configured', () => {
    const { unmount } = renderBilling(BILLING());
    expect(screen.queryByTestId('billing-buyer')).not.toBeInTheDocument();
    unmount();
    renderBilling(
      BILLING({
        buyer: {
          isInvoicingEnabled: true,
          isParent: false,
          hasBuyer: false,
          firstName: 'Ola',
          lastName: 'Nowak',
        },
      })
    );
    const buyer = screen.getByTestId('billing-buyer');
    expect(within(buyer).getByText('Dane do faktury')).toBeInTheDocument();
    expect(within(buyer).getByLabelText('Imię')).toHaveValue('Ola');
  });

  it('shows the inFakt invoice number in the purchase row', () => {
    renderBilling(
      BILLING({
        purchases: [
          { ...PURCHASE('pending'), invoiceStatus: 'issued', invoiceNumber: '3/12/2026' },
        ],
      })
    );
    const [row] = screen.getAllByTestId('purchase-row');
    expect(within(row).getByTestId('purchase-invoice')).toHaveTextContent('3/12/2026');
  });

  it('shows only the error when billing could not be loaded', () => {
    renderBilling(BILLING({ hasLoadError: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać rozliczeń');
    expect(screen.queryByTestId('student-billing-balance')).not.toBeInTheDocument();
  });
});

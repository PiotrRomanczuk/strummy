/**
 * Component tests: the student card's "Rozliczenia" tab (design v2 1d), in Polish.
 *
 * @see components/users/StudentDetail.Billing.tsx
 */

import React from 'react';
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import type { StudentBilling } from '@/lib/services/billing/student-billing-queries';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { StudentDetailBilling } from './StudentDetail.Billing';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/billing-purchases', () => ({
  createPackagePurchase: jest.fn(),
  markPackagePurchasePaid: jest.fn(),
  cancelPackagePurchase: jest.fn(),
}));

const PURCHASE = (status: StudentPurchase['status']): StudentPurchase => ({
  id: `pu-${status}`,
  description: 'Karnet 4 lekcje',
  lessonCount: 4,
  amountCents: 48000,
  status,
  createdAt: '2026-12-01T10:00:00Z',
  dueOn: '2026-12-08',
  paidAt: status === 'paid' ? '2026-12-02T10:00:00Z' : null,
});

const BILLING = (over: Partial<StudentBilling> = {}): StudentBilling => ({
  hasLoadError: false,
  balance: 3,
  isCounting: true,
  purchases: [],
  ledger: [],
  packages: [{ id: 'p1', name: 'Karnet 4 lekcje', lessonCount: 4, priceCents: 48000 }],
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
        ],
      })
    );
    const [lesson, purchase] = screen.getAllByTestId('ledger-row');
    expect(lesson).toHaveTextContent('Lekcja');
    expect(lesson).toHaveTextContent('−1');
    expect(purchase).toHaveTextContent('Karnet „Karnet 4 lekcje”');
    expect(purchase).toHaveTextContent('+4');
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

  it('shows only the error when billing could not be loaded', () => {
    renderBilling(BILLING({ hasLoadError: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać rozliczeń');
    expect(screen.queryByTestId('student-billing-balance')).not.toBeInTheDocument();
  });
});

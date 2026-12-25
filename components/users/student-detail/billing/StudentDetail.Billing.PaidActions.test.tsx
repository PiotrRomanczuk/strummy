import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import {
  correctLessonBalance,
  refundPackagePurchase,
  undoPackagePayment,
} from '@/app/actions/billing-corrections';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { StudentBillingCorrection } from './StudentDetail.Billing.Correction';
import { StudentBillingPaidActions } from './StudentDetail.Billing.PaidActions';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
jest.mock('@/app/actions/billing-corrections', () => ({
  undoPackagePayment: jest.fn(),
  refundPackagePurchase: jest.fn(),
  correctLessonBalance: jest.fn(),
}));

const SALE: StudentPurchase = {
  id: 'pu-1',
  kind: 'package',
  description: 'Karnet 4 lekcje',
  lessonCount: 4,
  amountCents: 48000,
  status: 'paid',
  paymentMethod: 'transfer',
  paymentUrl: null,
  invoiceStatus: 'skipped',
  invoiceNumber: null,
  invoiceError: null,
  dueOn: null,
  paidAt: '2026-12-02T10:00:00Z',
  refundedCents: null,
  createdAt: '2026-12-01T10:00:00Z',
};
const renderActions = (over: Partial<StudentPurchase> = {}, balance = 3) =>
  renderPolish(<StudentBillingPaidActions purchase={{ ...SALE, ...over }} balance={balance} />);

beforeEach(() => {
  jest.clearAllMocks();
  for (const action of [undoPackagePayment, refundPackagePurchase, correctLessonBalance]) {
    (action as jest.Mock).mockResolvedValue({ ok: true });
  }
});

describe('a paid package', () => {
  it('says what a refund gives back and records it only after the confirmation', async () => {
    renderActions();
    await userEvent.click(screen.getByRole('button', { name: 'Zwrot' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Z salda zejdą 3 niewykorzystane lekcje.');
    expect(dialog).toHaveTextContent(/Do oddania: 360,00\s*zł/);
    expect(refundPackagePurchase).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Zwrot' }));
    expect(refundPackagePurchase).toHaveBeenCalledWith({ purchaseId: 'pu-1' });
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });

  it('takes a payment back after the confirmation, and keeps the dialog on a failure', async () => {
    (undoPackagePayment as jest.Mock).mockResolvedValue({ error: 'x' });
    renderActions();
    await userEvent.click(screen.getByRole('button', { name: 'Cofnij wpłatę' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cofnij wpłatę' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Nie udało się zapisać');
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('with an invoice offers only the refund and points to inFakt', async () => {
    renderActions({ invoiceNumber: '12/2026', invoiceStatus: 'issued' });
    expect(screen.queryByRole('button', { name: 'Cofnij wpłatę' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Zwrot' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Fakturę skoryguj w inFakt.');
  });

  it('offers no refund once every lesson was held', () => {
    renderActions({}, 0);
    expect(screen.queryByRole('button', { name: 'Zwrot' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cofnij wpłatę' })).toBeInTheDocument();
  });
});

describe('correcting the balance', () => {
  it('sends the number and the reason, then closes the form', async () => {
    renderPolish(<StudentBillingCorrection studentId="s1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Popraw saldo' }));
    await userEvent.type(screen.getByLabelText('Lekcje (+/−)'), '-2');
    await userEvent.type(screen.getByLabelText('Powód'), 'Pomyłka');
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(correctLessonBalance).toHaveBeenCalledWith({
      studentId: 's1',
      delta: '-2',
      note: 'Pomyłka',
    });
    await waitFor(() =>
      expect(screen.queryByTestId('balance-correction-form')).not.toBeInTheDocument()
    );
  });
});

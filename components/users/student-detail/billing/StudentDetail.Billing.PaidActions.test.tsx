import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import {
  correctLessonBalance,
  refundPackagePurchase,
  undoPackagePayment,
} from '@/app/actions/billing-corrections';
import { setPackageExpiry } from '@/app/actions/billing-validity';
import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { StudentBillingCorrection } from './StudentDetail.Billing.Correction';
import { StudentBillingPaidActions } from './StudentDetail.Billing.PaidActions';
import { StudentBillingValidity } from './StudentDetail.Billing.Validity';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
jest.mock('@/app/actions/billing-corrections', () => ({
  undoPackagePayment: jest.fn(),
  refundPackagePurchase: jest.fn(),
  correctLessonBalance: jest.fn(),
}));
jest.mock('@/app/actions/billing-validity', () => ({ setPackageExpiry: jest.fn() }));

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
  validDays: null,
  expiresOn: null,
  lessonsLeft: 3,
  createdAt: '2026-12-01T10:00:00Z',
};
const renderActions = (over: Partial<StudentPurchase> = {}) =>
  renderPolish(<StudentBillingPaidActions purchase={{ ...SALE, ...over }} />);

beforeEach(() => {
  jest.clearAllMocks();
  for (const action of [
    undoPackagePayment,
    refundPackagePurchase,
    correctLessonBalance,
    setPackageExpiry,
  ]) {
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

  it('offers no refund once every lesson of this package was held', () => {
    renderActions({ lessonsLeft: 0 });
    expect(screen.queryByRole('button', { name: 'Zwrot' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cofnij wpłatę' })).toBeInTheDocument();
  });
});

describe('the validity of a paid package', () => {
  const renderValidity = (over: Partial<StudentPurchase>) =>
    renderPolish(<StudentBillingValidity purchase={{ ...SALE, ...over }} />);

  it('is not offered for a package sold without a limit', () => {
    renderValidity({});
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('moves the last day, and an empty field lifts the limit', async () => {
    renderValidity({ validDays: 30, expiresOn: '2027-01-01' });
    await userEvent.click(screen.getByRole('button', { name: 'Zmień ważność' }));
    const field = screen.getByLabelText('Ostatni dzień karnetu');
    expect(field).toHaveValue('2027-01-01');
    expect(field).toHaveAttribute('min', '2026-12-02');
    await userEvent.clear(field);
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(setPackageExpiry).toHaveBeenCalledWith({ purchaseId: 'pu-1', expiresOn: '' });
    await waitFor(() => expect(screen.queryByLabelText('Ostatni dzień karnetu')).toBeNull());
  });

  it('ends the offer of a refund once the package expired', () => {
    renderActions({ validDays: 30, expiresOn: '2020-01-01' });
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

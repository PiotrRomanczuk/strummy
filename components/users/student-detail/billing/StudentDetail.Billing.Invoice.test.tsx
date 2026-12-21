import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { StudentBillingInvoice } from './StudentDetail.Billing.Invoice';

// The server action is a network boundary in a component test; its behaviour
// is tested on the dev stack (app/actions/billing-invoices.rls.test.ts).
jest.mock('@/app/actions/billing-invoices', () => ({ retryPurchaseInvoice: jest.fn() }));

const sale = (overrides: Partial<StudentPurchase> = {}): StudentPurchase => ({
  id: 'p1',
  description: 'Karnet 4',
  lessonCount: 4,
  amountCents: 48000,
  status: 'pending',
  paymentMethod: null,
  paymentUrl: null,
  invoiceStatus: 'pending',
  invoiceNumber: null,
  invoiceError: null,
  dueOn: '2026-12-05',
  paidAt: null,
  createdAt: '2026-11-28T10:00:00Z',
  ...overrides,
});

describe('StudentBillingInvoice', () => {
  it('shows the number and the payment link of an issued invoice', () => {
    renderPolish(
      <StudentBillingInvoice
        purchase={sale({
          invoiceStatus: 'issued',
          invoiceNumber: '3/11/2026',
          paymentUrl: 'https://pay.example.test/x',
        })}
      />
    );
    expect(screen.getByText('Faktura 3/11/2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Link do płatności' })).toHaveAttribute(
      'href',
      'https://pay.example.test/x'
    );
  });

  it('says when an issued invoice has no payment link yet', () => {
    renderPolish(
      <StudentBillingInvoice
        purchase={sale({ invoiceStatus: 'issued', invoiceNumber: '3/11/2026' })}
      />
    );
    expect(screen.getByText('bez linku do płatności')).toBeInTheDocument();
  });

  it('says that the invoice of a withdrawn sale is still in inFakt', () => {
    renderPolish(
      <StudentBillingInvoice
        purchase={sale({
          status: 'cancelled',
          invoiceStatus: 'issued',
          invoiceNumber: '3/11/2026',
        })}
      />
    );
    expect(screen.getByText(/Faktura została w inFakt/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('explains a failure in Polish and offers a retry', () => {
    renderPolish(
      <StudentBillingInvoice
        purchase={sale({
          invoiceStatus: 'failed',
          invoiceError: 'no_bank_account: No bank account configured in inFakt.',
        })}
      />
    );
    expect(screen.getByText('Faktura niewystawiona')).toBeInTheDocument();
    expect(screen.getByTestId('purchase-invoice-error')).toHaveTextContent(
      'Konto inFakt nie ma rachunku bankowego'
    );
    expect(screen.getByRole('button', { name: 'Ponów' })).toBeInTheDocument();
  });

  it('keeps inFakt’s own words for a refused document', () => {
    renderPolish(
      <StudentBillingInvoice
        purchase={sale({ invoiceStatus: 'failed', invoiceError: 'validation: Brak nazwy klienta' })}
      />
    );
    expect(screen.getByTestId('purchase-invoice-error')).toHaveTextContent(
      'inFakt odrzucił dokument: Brak nazwy klienta'
    );
  });

  it('names an unstored inFakt document and offers no retry that could issue a second one', () => {
    renderPolish(
      <StudentBillingInvoice
        purchase={sale({
          invoiceStatus: 'issuing',
          invoiceError: 'orphan_document: inFakt id 1001, number 1/11/2026',
        })}
      />
    );
    expect(screen.getByText('Faktura w trakcie wystawiania')).toBeInTheDocument();
    expect(screen.getByTestId('purchase-invoice-error')).toHaveTextContent(
      'inFakt wystawił dokument (inFakt id 1001, number 1/11/2026)'
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('marks a sale that is never invoiced and offers nothing to do', () => {
    renderPolish(<StudentBillingInvoice purchase={sale({ invoiceStatus: 'skipped' })} />);
    expect(screen.getByText('Bez faktury')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

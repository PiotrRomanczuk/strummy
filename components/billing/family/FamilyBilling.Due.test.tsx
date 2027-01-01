import React from 'react';
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { StudentPurchase } from '@/lib/services/billing/student-billing.helpers';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { FamilyBillingDue } from './FamilyBilling.Due';

const purchase = (overrides: Partial<StudentPurchase> = {}): StudentPurchase => ({
  id: 'p1',
  description: 'Karnet miesięczny',
  lessonCount: 4,
  amountCents: 48000,
  status: 'pending',
  paymentMethod: null,
  paymentUrl: null,
  invoiceStatus: 'skipped',
  invoiceNumber: null,
  invoiceError: null,
  dueOn: '2026-12-15',
  paidAt: null,
  createdAt: '2026-12-01T10:00:00Z',
  ...overrides,
});

describe('FamilyBillingDue', () => {
  it('renders nothing when nothing is due', () => {
    const { container } = renderPolish(<FamilyBillingDue open={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('row with a payment link: opens in a new tab, safely, and says so', () => {
    renderPolish(<FamilyBillingDue open={[purchase({ paymentUrl: 'https://pay.example/x' })]} />);
    const row = screen.getByTestId('family-open-purchase');
    expect(row).toHaveTextContent('Karnet miesięczny · 4 lekcje');
    expect(row).toHaveTextContent('termin');

    const link = within(row).getByRole('link', { name: 'Zapłać' });
    expect(link).toHaveAttribute('href', 'https://pay.example/x');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAccessibleDescription('otwiera się w nowej karcie');
    expect(within(row).queryByText(/Płatność online pojawi się/)).not.toBeInTheDocument();
  });

  it('shows the inFakt invoice number, a dash while there is none', () => {
    renderPolish(
      <FamilyBillingDue
        open={[
          purchase({ invoiceStatus: 'issued', invoiceNumber: 'FV 7/12/2026' }),
          purchase({ id: 'p2', invoiceStatus: 'pending' }),
        ]}
      />
    );
    expect(screen.getByText('Faktura')).toBeInTheDocument();
    const [issued, pending] = screen.getAllByTestId('family-open-purchase');
    expect(issued).toHaveTextContent('FV 7/12/2026');
    expect(pending).not.toHaveTextContent('FV');
    expect(pending).toHaveTextContent('—');
  });

  it('row without a link: transfer text instead of a button', () => {
    renderPolish(
      <FamilyBillingDue open={[purchase({ id: 'p2', description: 'Lekcja pojedyncza' })]} />
    );
    const row = screen.getByTestId('family-open-purchase');
    expect(within(row).queryByRole('link')).not.toBeInTheDocument();
    expect(row).toHaveTextContent('Zapłać nauczycielowi przelewem albo gotówką');
    // No promise of a feature that does not exist yet (#3742).
    expect(row).not.toHaveTextContent(/wkrótce/);
  });

  it('shows the transfer details once, under the list, and points to them', () => {
    renderPolish(
      <FamilyBillingDue
        open={[purchase(), purchase({ id: 'p2' })]}
        transferInstructions={'Konto: 11 2222\nTytuł: imię ucznia'}
      />
    );
    expect(screen.getAllByTestId('family-transfer-details')).toHaveLength(1);
    expect(screen.getByTestId('family-transfer-details')).toHaveTextContent('Konto: 11 2222');
    const [row] = screen.getAllByTestId('family-open-purchase');
    expect(row).toHaveTextContent('Zapłać przelewem, dane są pod listą.');
    expect(row).not.toHaveTextContent('gotówką');
  });
});

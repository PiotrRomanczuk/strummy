import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import type {
  FamilyBilling as FamilyBillingData,
  TeacherAccount,
} from '@/lib/services/billing/family-billing-queries';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { FamilyBillingPage } from './FamilyBilling.Page';

const account = (overrides: Partial<TeacherAccount> = {}): TeacherAccount => ({
  teacherId: 't1',
  teacherName: null,
  hasLoadError: false,
  balance: 0,
  ledger: [],
  purchases: [],
  lessonRate: null,
  hasActivity: true,
  priceList: [],
  transferInstructions: null,
  ...overrides,
});
const billing = (overrides: Partial<TeacherAccount> = {}): FamilyBillingData => ({
  accounts: [account(overrides)],
});

const me = { id: 'me', name: 'Ja', href: '/dashboard/billing' };
const jan = { id: 'jan', name: 'Jan', href: '/dashboard/billing?child=jan' };
const zosia = { id: 'zosia', name: 'Zosia', href: '/dashboard/billing?child=zosia' };

describe('FamilyBillingPage balance variants (Polish)', () => {
  it.each([
    [3, 'Zostały 3 lekcje'],
    [1, 'Została 1 lekcja'],
    [0, 'Brak opłaconych lekcji'],
    [-2, '2 lekcje do zapłaty'],
  ])('balance %i reads "%s"', (balance, text) => {
    renderPolish(
      <FamilyBillingPage billing={billing({ balance })} subjects={[me]} activeId="me" />
    );
    expect(screen.getByTestId('student-billing-balance')).toHaveTextContent(text);
  });

  it('explains a negative balance, and only then', () => {
    const hint = /Odbyte lekcje ponad karnet/;
    const { unmount } = renderPolish(
      <FamilyBillingPage billing={billing({ balance: -2 })} subjects={[me]} activeId="me" />
    );
    expect(screen.getByText(hint)).toBeInTheDocument();
    unmount();
    renderPolish(
      <FamilyBillingPage billing={billing({ balance: 2 })} subjects={[me]} activeId="me" />
    );
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });
});

describe('FamilyBillingPage heading and subject switch', () => {
  it('student: plain title and no switch with one subject', () => {
    renderPolish(<FamilyBillingPage billing={billing()} subjects={[me]} activeId="me" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Rozliczenia' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('parent with two children: names the child and offers the switch', () => {
    renderPolish(
      <FamilyBillingPage
        billing={billing()}
        subjects={[jan, zosia]}
        activeId="jan"
        childName="Jan"
      />
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Rozliczenia — Jan' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Jan' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Zosia' })).toHaveAttribute(
      'href',
      '/dashboard/billing?child=zosia'
    );
  });

  it('student who is also a parent: on the child, links back to their own billing', () => {
    renderPolish(
      <FamilyBillingPage billing={billing()} subjects={[me, jan]} activeId="jan" childName="Jan" />
    );
    const own = screen.getByRole('link', { name: 'Ja' });
    expect(own).toHaveAttribute('href', '/dashboard/billing');
    expect(own).not.toHaveAttribute('aria-current');
  });
});

describe('FamilyBillingPage without billing', () => {
  it('shows only the "teacher does not handle billing" card', () => {
    renderPolish(
      <FamilyBillingPage billing={billing({ hasActivity: false })} subjects={[me]} activeId="me" />
    );
    expect(screen.getByTestId('family-billing-empty')).toHaveTextContent(
      'Nauczyciel nie prowadzi rozliczeń'
    );
    expect(screen.getByTestId('family-billing-empty')).toHaveTextContent(
      'Nauczyciel nie prowadzi jeszcze rozliczeń w Strummy'
    );
    expect(screen.queryByTestId('student-billing-balance')).not.toBeInTheDocument();
    expect(screen.queryByText('Zmiany salda')).not.toBeInTheDocument();
  });

  it('empty history says the balance has not changed yet', () => {
    renderPolish(<FamilyBillingPage billing={billing()} subjects={[me]} activeId="me" />);
    expect(screen.getByText('Saldo jeszcze się nie zmieniło.')).toBeInTheDocument();
  });
});

import React from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import {
  computeTeacherFinance,
  type FinanceSale,
  type TeacherFinance as FinanceData,
} from '@/lib/services/billing/teacher-finance.helpers';

import { TeacherFinance } from './TeacherFinance';

const NOW = new Date();

const sale = (values: Partial<FinanceSale>): FinanceSale => ({
  id: 'p1',
  studentId: 'st1',
  studentName: 'Marta Wisniewska',
  description: 'Package 4 lessons',
  amountCents: 48000,
  status: 'paid',
  dueOn: null,
  paidAt: NOW.toISOString(),
  createdAt: '2019-12-20T10:00:00Z',
  paymentMethod: 'transfer',
  ...values,
});

const make = (sales: FinanceSale[], balances = [] as Parameters<typeof computeTeacherFinance>[1]) =>
  ({ hasLoadError: false, ...computeTeacherFinance(sales, balances, NOW) }) as FinanceData;

const finance = make(
  [
    sale({ id: 'a' }),
    sale({ id: 'b', studentId: 'st2', studentName: 'Tomasz Nowak', paymentMethod: 'cash' }),
    sale({ id: 'c', status: 'pending', paidAt: null, studentId: 'st3', studentName: 'Karol Z' }),
  ],
  [
    { studentId: 'st1', studentName: 'Marta Wisniewska', balance: 4 },
    { studentId: 'st3', studentName: 'Karol Z', balance: -2 },
  ]
);

describe('Students tab', () => {
  it('lists every student, the neediest first, linked to their card', () => {
    renderWithIntl(<TeacherFinance finance={finance} tab="students" filter="all" />);
    const list = within(screen.getByTestId('finance-students'));
    expect(list.getByRole('link', { name: 'All · 3' })).toHaveAttribute('aria-current', 'page');
    expect(list.getByRole('link', { name: 'Negative balance · 1' })).toHaveAttribute(
      'href',
      '/dashboard/billing?tab=students&filter=negative'
    );
    const names = list
      .getAllByRole('link', { name: /^Open student: / })
      .map((link) => link.getAttribute('aria-label'));
    expect(names).toEqual([
      'Open student: Karol Z',
      'Open student: Tomasz Nowak',
      'Open student: Marta Wisniewska',
    ]);
    // Once in the desktop column, once in the phone meta line.
    expect(list.getAllByText('no payments')).toHaveLength(2);
    expect(list.getByRole('link', { name: 'Open student: Karol Z' })).toHaveAttribute(
      'href',
      '/dashboard/users/st3'
    );
  });

  it('filters, and says so when the filter is empty', () => {
    const none = make([sale({ id: 'a' })], [{ studentId: 'st1', studentName: 'Ola', balance: 9 }]);
    renderWithIntl(
      <TeacherFinance finance={none} tab="students" filter="all" studentFilter="negative" />
    );
    expect(screen.getByText('Nobody has a negative balance.')).toBeInTheDocument();
  });

  it('shows the low-balance filter result', () => {
    renderWithIntl(
      <TeacherFinance finance={finance} tab="students" filter="all" studentFilter="low" />
    );
    const list = within(screen.getByTestId('finance-students'));
    expect(list.getAllByText('Tomasz Nowak').length).toBeGreaterThan(0);
    expect(list.queryByText('Karol Z')).not.toBeInTheDocument();
  });
});

describe('Income tab', () => {
  it('shows the month, its total and the paid sales', () => {
    renderWithIntl(<TeacherFinance finance={finance} tab="income" filter="all" />);
    const income = within(screen.getByTestId('finance-income'));
    expect(income.getByText('2 payments', { exact: false })).toBeInTheDocument();
    expect(income.getAllByText('Tomasz Nowak').length).toBeGreaterThan(0);
    expect(income.getAllByText('Cash').length).toBeGreaterThan(0);
    expect(income.getByLabelText('Previous month')).toHaveAttribute(
      'href',
      expect.stringContaining('tab=income&month=')
    );
    expect(income.getByLabelText('Next month')).toHaveAttribute('aria-disabled', 'true');
  });

  it('is empty for a month without payments, and lets you step forward', () => {
    renderWithIntl(<TeacherFinance finance={finance} tab="income" filter="all" month="2020-01" />);
    expect(screen.getByText('No payments this month')).toBeInTheDocument();
    expect(screen.getByLabelText('Next month')).toHaveAttribute(
      'href',
      expect.stringContaining('month=2020-02')
    );
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('downloads a CSV of the visible rows', () => {
    const create = jest.fn(() => 'blob:x');
    const revoke = jest.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    renderWithIntl(<TeacherFinance finance={finance} tab="income" filter="all" />);
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(create).toHaveBeenCalledTimes(1);
    const blob = (create.mock.calls[0] as unknown as [Blob])[0];
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
  });

  it('shows an error when the file cannot be made', () => {
    Object.assign(URL, {
      createObjectURL: () => {
        throw new Error('no');
      },
      revokeObjectURL: jest.fn(),
    });
    renderWithIntl(<TeacherFinance finance={finance} tab="income" filter="all" />);
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Could not prepare the CSV file');
  });
});

describe('Tabs', () => {
  it('offers Summary, Due, Students and Income in that order', () => {
    renderWithIntl(<TeacherFinance finance={finance} tab="students" filter="all" />);
    const nav = within(screen.getByRole('navigation', { name: 'Finance tabs' }));
    expect(nav.getAllByRole('link').map((l) => l.textContent?.replace(/\d+$/, ''))).toEqual([
      'Summary',
      'Amounts due',
      'Students',
      'Income',
    ]);
  });
});

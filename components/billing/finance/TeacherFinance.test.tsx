import React from 'react';
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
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
  status: 'pending',
  dueOn: '2020-01-10',
  paidAt: null,
  createdAt: '2019-12-20T10:00:00Z',
  ...values,
});

const make = (sales: FinanceSale[], balances = [] as Parameters<typeof computeTeacherFinance>[1]) =>
  ({ hasLoadError: false, ...computeTeacherFinance(sales, balances, NOW) }) as FinanceData;

const mixed = make(
  [
    sale({ id: 'a' }),
    sale({ id: 'b', studentId: 'st2', studentName: 'Tomasz Nowak', dueOn: '2999-01-01' }),
    sale({ id: 'c', status: 'paid', paidAt: NOW.toISOString(), amountCents: 10000 }),
  ],
  [
    { studentId: 'st3', studentName: 'Karol Zielinski', balance: -2 },
    { studentId: 'st4', studentName: 'Anna Kowalska', balance: 1 },
  ]
);

describe('TeacherFinance summary', () => {
  it('shows the four figures and the people to act on', () => {
    renderWithIntl(<TeacherFinance finance={mixed} tab="summary" filter="all" />);
    const stats = within(screen.getByTestId('finance-stats'));
    expect(stats.getByText('Amounts due')).toBeInTheDocument();
    expect(stats.getByText('2 unpaid sales')).toBeInTheDocument();
    expect(stats.getByText('1 sale · oldest', { exact: false })).toBeInTheDocument();
    expect(stats.getByText('2 students')).toBeInTheDocument();
    expect(stats.getByText('1 with balance 0–1 · 1 with negative balance')).toBeInTheDocument();

    expect(screen.getByText(/days overdue/)).toBeInTheDocument();
    expect(screen.getByText('Balance -2 · 2 lessons over the package')).toBeInTheDocument();
    expect(screen.getByText('1 lesson left')).toBeInTheDocument();
    const open = screen.getAllByRole('link', { name: 'Open student' });
    expect(open[0]).toHaveAttribute('href', '/dashboard/users/st1');
  });

  it('has tabs with the amount-due count, summary active', () => {
    renderWithIntl(<TeacherFinance finance={mixed} tab="summary" filter="all" />);
    expect(screen.getByRole('link', { name: 'Summary' })).toHaveAttribute('aria-current', 'page');
    const due = screen.getByRole('link', { name: /Amounts due\s*2/ });
    expect(due).toHaveAttribute('href', '/dashboard/billing?tab=due');
  });

  it('says so when nothing is overdue or running out', () => {
    const calm = make([sale({ dueOn: '2999-01-01' })]);
    renderWithIntl(<TeacherFinance finance={calm} tab="summary" filter="all" />);
    expect(screen.getByText('Nothing overdue.')).toBeInTheDocument();
    expect(screen.getByText('Nobody is running out of lessons.')).toBeInTheDocument();
  });

  it('reads in Polish too', () => {
    renderPolish(<TeacherFinance finance={mixed} tab="summary" filter="all" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Finanse' })).toBeInTheDocument();
    expect(screen.getByText('Kończą się lekcje', { selector: 'p' })).toBeInTheDocument();
  });
});

describe('TeacherFinance states', () => {
  it('invites to set a price list when nothing was ever sold', () => {
    renderWithIntl(<TeacherFinance finance={make([])} tab="summary" filter="all" />);
    expect(screen.getByText('Your finances will show up here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set price list' })).toHaveAttribute(
      'href',
      '/dashboard/settings?tab=billing'
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('shows the error with a way to retry the same tab', () => {
    renderWithIntl(
      <TeacherFinance finance={{ ...mixed, hasLoadError: true }} tab="due" filter="overdue" />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load finances');
    expect(screen.getByRole('link', { name: 'Try again' })).toHaveAttribute(
      'href',
      '/dashboard/billing?tab=due&filter=overdue'
    );
  });
});

describe('TeacherFinance amounts due', () => {
  it('lists unpaid sales with the total, overdue marked, each row linking to the student', () => {
    renderWithIntl(<TeacherFinance finance={mixed} tab="due" filter="all" />);
    expect(screen.getByRole('link', { name: 'All · 2' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Overdue · 1' })).toHaveAttribute(
      'href',
      '/dashboard/billing?tab=due&filter=overdue'
    );
    expect(screen.getByText(/Total to pay/)).toHaveTextContent('960');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open student: Marta Wisniewska' })).toHaveAttribute(
      'href',
      '/dashboard/users/st1'
    );
    expect(screen.getByRole('link', { name: 'Open student: Tomasz Nowak' })).toBeInTheDocument();
    expect(screen.getAllByText(/days overdue/).length).toBeGreaterThan(0);
  });

  it('narrows to overdue and recounts the total', () => {
    renderWithIntl(<TeacherFinance finance={mixed} tab="due" filter="overdue" />);
    expect(screen.getByRole('link', { name: 'Overdue · 1' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByText(/Total to pay/)).toHaveTextContent('480');
    expect(screen.queryByText('Tomasz Nowak')).not.toBeInTheDocument();
  });

  it('says nothing is overdue when the filter is empty', () => {
    const none = make([sale({ dueOn: '2999-01-01' })]);
    renderWithIntl(<TeacherFinance finance={none} tab="due" filter="overdue" />);
    expect(screen.getByText('Nothing overdue.')).toBeInTheDocument();
    expect(screen.queryByText('Marta Wisniewska')).not.toBeInTheDocument();
  });

  it('says everything is paid when there is nothing to collect', () => {
    const paid = make([sale({ status: 'paid', paidAt: NOW.toISOString() })]);
    renderWithIntl(<TeacherFinance finance={paid} tab="due" filter="all" />);
    expect(screen.getByText('Everything is paid')).toBeInTheDocument();
    expect(screen.getByText('There is no unpaid sale.')).toBeInTheDocument();
  });
});

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

import { TeacherLeads } from './TeacherLeads';
import {
  TEACHER_LEADS_TEMPLATE,
  pageRange,
  parseTeacherLeadsParams,
  phoneHref,
  teacherLeadsHref,
  totalPagesFor,
} from './teacher-leads.helpers';

const mockSetReplied = jest.fn();
jest.mock('@/app/actions/admin/teacher-leads', () => ({
  setTeacherLeadReplied: (...args: unknown[]) => mockSetReplied(...args),
}));
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

// Invented people only: this repo is public.
const lead = (over: Partial<TeacherLeadListItem>): TeacherLeadListItem => ({
  id: '00000000-0000-4000-8000-000000000001',
  created_at: '2026-11-20T10:00:00Z',
  full_name: 'Jan Testowy',
  email: 'jan@example.com',
  phone: '+48 600 100 200',
  preferred_time: 'sobota rano',
  locale: 'pl',
  source: 'facebook',
  status: 'new',
  ...over,
});

const ALL = parseTeacherLeadsParams({});

describe('teacher-leads helpers', () => {
  it('parses page and filter, falling back to page 1 / all', () => {
    expect(parseTeacherLeadsParams({ page: '3', filter: 'unhandled' })).toEqual({
      page: 3,
      filter: 'unhandled',
    });
    expect(parseTeacherLeadsParams({ page: '-2', filter: 'bogus' })).toEqual({
      page: 1,
      filter: 'all',
    });
  });

  it('keeps defaults out of the URL and resets the page on a filter change', () => {
    const onPage3 = { page: 3, filter: 'all' as const };
    expect(teacherLeadsHref({ filter: 'unhandled' }, onPage3)).toBe(
      '/dashboard/admin/teacher-leads?filter=unhandled'
    );
    expect(teacherLeadsHref({ page: 2 }, ALL)).toBe('/dashboard/admin/teacher-leads?page=2');
  });

  it('turns a page into an inclusive row range', () => {
    expect(pageRange(1)).toEqual([0, 24]);
    expect(pageRange(3, 10)).toEqual([20, 29]);
    expect(totalPagesFor(0)).toBe(1);
    expect(totalPagesFor(26)).toBe(2);
  });

  it('builds the tel: link from the leading phone number only', () => {
    expect(phoneHref('600 100 200 (po 18)')).toBe('tel:600100200');
    expect(phoneHref('+48 600 100 200')).toBe('tel:+48600100200');
    expect(phoneHref('po 18, proszę napisać')).toBeNull();
  });
});

describe('TeacherLeads', () => {
  beforeEach(() => jest.clearAllMocks());

  it('lists each lead with its date, name, address, language and source', async () => {
    await renderServerTree(
      <TeacherLeads
        params={ALL}
        page={{
          count: 2,
          leads: [
            lead({}),
            lead({
              id: 'b',
              full_name: 'Ann Example',
              email: 'ann@example.com',
              locale: 'en',
              source: null,
              status: 'contacted',
            }),
          ],
        }}
      />
    );

    const rows = screen.getAllByTestId('teacher-lead-row');
    expect(rows).toHaveLength(2);
    const first = within(rows[0]);
    expect(first.getByText('Jan Testowy')).toBeInTheDocument();
    // The address is a mailto link both in the desktop cell and in the phone meta line.
    const mailLinks = first.getAllByRole('link', { name: 'jan@example.com' });
    expect(mailLinks).toHaveLength(2);
    mailLinks.forEach((link) => expect(link).toHaveAttribute('href', 'mailto:jan@example.com'));
    expect(first.getByText('Polish')).toBeInTheDocument();
    expect(first.getByText('facebook')).toBeInTheDocument();
    expect(first.getAllByText('New').length).toBeGreaterThan(0);
    expect(within(rows[1]).getAllByText('Replied').length).toBeGreaterThan(0);
    expect(within(rows[1]).getByText('—')).toBeInTheDocument();
  });

  it('shows the phone as a tel link and the preferred time, also on the stacked phone row', async () => {
    await renderServerTree(<TeacherLeads params={ALL} page={{ count: 1, leads: [lead({})] }} />);

    expect(screen.getByText('Email · Phone')).toBeInTheDocument();
    expect(screen.getByText('Preferred time')).toBeInTheDocument();
    const row = screen.getByTestId('teacher-lead-row');
    const phoneLinks = within(row).getAllByRole('link', { name: '+48 600 100 200' });
    expect(phoneLinks).toHaveLength(2);
    phoneLinks.forEach((link) => expect(link).toHaveAttribute('href', 'tel:+48600100200'));
    // Bare under its column header; named where the header is hidden.
    expect(within(row).getByText('sobota rano')).toBeInTheDocument();
    const desktopLinks = [
      ...phoneLinks,
      ...within(row).getAllByRole('link', { name: 'jan@example.com' }),
    ].filter((link) => !link.closest('.ui-datalist-mobile-meta'));
    expect(desktopLinks).toHaveLength(2);
    desktopLinks.forEach((link) =>
      expect(link).toHaveClass(
        'pointer-coarse:inline-flex',
        'pointer-coarse:min-h-11',
        'pointer-coarse:items-center'
      )
    );
    expect(within(row).getByRole('button')).toHaveClass('max-[861px]:min-h-11');

    // Below the grid breakpoint the cells are hidden; the meta line stacks what they held.
    const meta = row.querySelector('.ui-datalist-mobile-meta');
    const stack = meta?.firstElementChild as HTMLElement;
    expect(stack).toHaveClass('flex', 'flex-col', 'break-words');
    expect(within(stack).getByText('Preferred time: sobota rano')).toBeInTheDocument();
    // The link itself is the 44 px target: a taller wrapper would not react to a tap.
    const call = within(stack).getByRole('link', { name: '+48 600 100 200' });
    expect(call).toHaveClass('inline-flex', 'min-h-11', 'items-center');
    const mail = within(stack).getByRole('link', { name: 'jan@example.com' });
    expect(mail).toHaveClass('inline-flex', 'min-h-11', 'items-center', 'break-all');
  });

  it('shows a dash for a missing phone and time, and no empty line on the phone row', async () => {
    await renderServerTree(
      <TeacherLeads
        params={ALL}
        page={{ count: 1, leads: [lead({ phone: null, preferred_time: null })] }}
      />
    );

    const row = screen.getByTestId('teacher-lead-row');
    expect(within(row).getAllByText('—')).toHaveLength(2);
    expect(row.querySelector('a[href^="tel:"]')).toBeNull();
    const stack = row.querySelector('.ui-datalist-mobile-meta')?.firstElementChild;
    expect(stack?.children).toHaveLength(1);
  });

  it('shows a phone field without a number as plain text, not a link', async () => {
    await renderServerTree(
      <TeacherLeads params={ALL} page={{ count: 1, leads: [lead({ phone: 'po 18' })] }} />
    );

    const row = screen.getByTestId('teacher-lead-row');
    expect(within(row).getAllByText('po 18')).toHaveLength(2);
    expect(row.querySelector('a[href^="tel:"]')).toBeNull();
  });

  it('keeps to four columns, with date, language and source under the name', async () => {
    await renderServerTree(<TeacherLeads params={ALL} page={{ count: 1, leads: [lead({})] }} />);

    const row = screen.getByTestId('teacher-lead-row');
    // Narrow enough for the narrowest grid: the desktop card is 565 px at an 861 px viewport.
    expect(row.querySelector('.ui-datalist-grid')).toHaveStyle({
      '--cols': TEACHER_LEADS_TEMPLATE,
    });
    // Four tracks; the last one holds the Polish reply button (136 px).
    const tracks = TEACHER_LEADS_TEMPLATE.split(/(?<!,) /);
    expect(tracks).toHaveLength(4);
    expect(tracks[3]).toBe('136px');
    const identity = within(row).getByText('Jan Testowy').parentElement as HTMLElement;
    ['Polish', 'facebook'].forEach((text) =>
      expect(within(identity).getByText(text).closest('.ui-datalist-desktop')).not.toBeNull()
    );
    expect(identity.querySelector('time')?.closest('.ui-datalist-desktop')).not.toBeNull();
  });

  it('marks the active filter and links to the unhandled view', async () => {
    await renderServerTree(<TeacherLeads params={ALL} page={{ count: 0, leads: [] }} />);
    expect(screen.getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Unhandled' })).toHaveAttribute(
      'href',
      '/dashboard/admin/teacher-leads?filter=unhandled'
    );
    expect(screen.getByText('No one has filled in the For teachers form yet.')).toBeInTheDocument();
  });

  it('says so when every lead has a reply', async () => {
    await renderServerTree(
      <TeacherLeads params={{ page: 1, filter: 'unhandled' }} page={{ count: 0, leads: [] }} />
    );
    expect(screen.getByText('Every lead has a reply.')).toBeInTheDocument();
  });

  it('paginates from the server count', async () => {
    await renderServerTree(<TeacherLeads params={ALL} page={{ count: 30, leads: [lead({})] }} />);
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      '/dashboard/admin/teacher-leads?page=2'
    );
  });

  it('marks a lead replied through the server action and refreshes the list', async () => {
    mockSetReplied.mockResolvedValue({ success: true });
    await renderServerTree(<TeacherLeads params={ALL} page={{ count: 1, leads: [lead({})] }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Mark Jan Testowy as replied' }));

    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockSetReplied).toHaveBeenCalledWith({
      id: '00000000-0000-4000-8000-000000000001',
      isReplied: true,
    });
  });
});

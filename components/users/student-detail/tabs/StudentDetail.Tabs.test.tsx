/**
 * Component tests: the student card's tab strip lives in the address (`?tab=`).
 *
 * @see components/users/StudentDetail.Body.tsx
 */

import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { resetTestSearch, setTestSearch } from '@/lib/testing/navigation-store';

import { StudentDetailBody } from '../StudentDetail.Body';

const mockPush = jest.fn();
jest.mock('next/navigation', () => {
  const nav = jest.requireActual('@/lib/testing/navigation-store');
  return {
    useRouter: jest.fn(() => ({
      refresh: jest.fn(),
      push: (url: string, options?: unknown) => {
        nav.applyTestUrl(url);
        mockPush(url, options);
      },
    })),
    usePathname: () => nav.TEST_PATHNAME,
    useSearchParams: nav.useTestSearchParams,
  };
});

jest.mock('@/lib/config/features', () => ({ SHOW_PRACTICE_FEATURES: false }));

const renderBody = (billing: boolean) =>
  renderWithIntl(
    <StudentDetailBody
      repertoire={[]}
      lessons={[]}
      practiceHistory={[]}
      practiceSessions={[]}
      now={Date.parse('2026-12-09T12:00:00Z')}
      nextLesson={null}
      canEdit
      studentId="student-1"
      studentSkills={[]}
      availableSkills={[]}
      enabledFeatures={[]}
      isAtRisk={false}
      billing={
        billing
          ? {
              balance: 0,
              packages: [],
              buyer: {
                isInvoicingEnabled: false,
                isParent: false,
                hasBuyer: false,
                firstName: '',
                lastName: '',
              },
              purchases: [],
              ledger: [],
              hasLoadError: false,
              isCounting: true,
            }
          : null
      }
    />
  );

const selected = () => screen.getByRole('tab', { selected: true });

beforeEach(() => {
  mockPush.mockReset();
  resetTestSearch();
});

describe('student card tabs in the address', () => {
  it('opens the overview when there is no ?tab=', () => {
    renderBody(false);
    expect(selected()).toHaveTextContent('Overview');
  });

  it('opens the tab named in ?tab=', () => {
    setTestSearch('tab=lessons');
    renderBody(false);
    expect(selected()).toHaveTextContent('Lessons');
  });

  it.each(['nope', 'practice', 'billing'])('falls back to the overview for ?tab=%s', (value) => {
    setTestSearch(`tab=${value}`);
    renderBody(false);
    expect(selected()).toHaveTextContent('Overview');
  });

  it('opens the billing tab when this viewer has billing data', () => {
    setTestSearch('tab=billing');
    renderBody(true);
    expect(selected()).toHaveTextContent('Billing');
  });

  it('writes the chosen tab to the address without scrolling', () => {
    renderBody(false);
    fireEvent.click(screen.getByRole('tab', { name: /Repertoire/ }));
    expect(mockPush).toHaveBeenCalledWith('/dashboard/users/student-1?tab=repertoire', {
      scroll: false,
    });
    expect(selected()).toHaveTextContent('Repertoire');
  });

  it('drops the parameter when going back to the overview', () => {
    setTestSearch('tab=skills');
    renderBody(false);
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(mockPush).toHaveBeenCalledWith('/dashboard/users/student-1', { scroll: false });
  });

  it('follows the address when it changes (browser back)', () => {
    setTestSearch('tab=lessons');
    renderBody(false);
    act(() => setTestSearch(''));
    expect(selected()).toHaveTextContent('Overview');
  });

  it('fills only the open tab as a pill on a phone (design v2 1f)', () => {
    setTestSearch('tab=lessons');
    renderBody(false);
    expect(selected()).toHaveClass('max-md:!bg-[var(--ink)]', 'max-md:!rounded-full');
    const other = screen.getByRole('tab', { name: 'Overview' });
    expect(other).toHaveClass('max-md:!rounded-full', 'max-md:!bg-[var(--card)]');
    expect(other).not.toHaveClass('max-md:!bg-[var(--ink)]');
  });
});

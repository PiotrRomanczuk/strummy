import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';

import { WeekDensityCard } from './TeacherDashboard.WeekDensity';

afterEach(() => __setMockLocale('en'));

describe('WeekDensityCard', () => {
  it.each([
    ['pl', '2026-07-20', '2026-07-26', '20–26 LIP'],
    ['en', '2026-07-20', '2026-07-26', 'JUL 20–26'],
    ['pl', '2026-07-27', '2026-08-02', '27 LIP–2 SIE'],
    ['en', '2026-07-27', '2026-08-02', 'JUL 27–AUG 2'],
    ['pl', '2026-12-28', '2027-01-03', '28 GRU 2026–3 STY 2027'],
  ] as const)('names the week in %s: %s to %s', async (locale, monday, sunday, label) => {
    __setMockLocale(locale);
    const day = (date: string) => ({ weekday: '', count: 0, date, isToday: false });
    const card = (
      <WeekDensityCard
        days={[day(monday), day(sunday)]}
        now={new Date(`${monday}T12:00:00`)}
        teachingHours={0}
        utilizationPct={0}
      />
    );
    renderPolish(await resolveServerTree(card));
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

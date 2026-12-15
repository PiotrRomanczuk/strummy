import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { StudentPracticeLog } from './StudentAssignments.PracticeLog';

const days = Array.from({ length: 7 }, (_, i) => ({ label: 'xx', minutes: i === 6 ? 10 : 0 }));

beforeEach(() => __setMockLocale('pl'));
afterEach(() => __setMockLocale('en'));

describe('StudentPracticeLog (pl)', () => {
  it('labels the bars with Polish weekdays ending on today, not the English label', async () => {
    // Wednesday: pn wt śr cz pt sb nd -> ends on śr
    await renderServerTree(
      <StudentPracticeLog days={days} dailyTarget={10} now={new Date(2026, 11, 9)} />
    );
    const labels = screen.getAllByText(/^(nd|pn|wt|śr|cz|pt|sb)$/).map((el) => el.textContent);
    expect(labels).toEqual(['cz', 'pt', 'sb', 'nd', 'pn', 'wt', 'śr']);
    expect(screen.queryByText('xx')).not.toBeInTheDocument();
  });
});

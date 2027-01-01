import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree, renderWithIntl } from '@/lib/testing/intl-test-utils';

import { RepertoireStatsCompareSheet } from './RepertoireStats.CompareSheet';
import { RepertoireStatsViewSelect } from './RepertoireStats.ViewSelect';
import { parseStatsParams } from './repertoire-stats.helpers';

const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

describe('RepertoireStatsViewSelect', () => {
  it('lists the views with their counts and switches the view in the URL', async () => {
    await renderServerTree(
      <RepertoireStatsViewSelect
        params={parseStatsParams({})}
        label="Views"
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'songs', label: 'Songs (466)' },
        ]}
      />
    );
    const select = screen.getByRole('combobox', { name: 'Views' });
    expect(select).toHaveValue('overview');
    fireEvent.change(select, { target: { value: 'songs' } });
    expect(push).toHaveBeenCalledWith('/dashboard/admin/repertoire-stats?view=songs');
  });
});

describe('RepertoireStatsCompareSheet', () => {
  it('opens the comparison as a sheet from the sticky button', () => {
    renderWithIntl(
      <RepertoireStatsCompareSheet count={2} title="Comparison">
        <p>Tempo rows</p>
      </RepertoireStatsCompareSheet>
    );
    expect(screen.queryByText('Tempo rows')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Comparison (2) — show' }));
    expect(screen.getByText('Tempo rows')).toBeInTheDocument();
  });
});

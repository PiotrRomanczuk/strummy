/** The same Thursday twice: five rows before, five after, times from messages. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import plMessages from '@/messages/pl.json';
import { DayInTheLife } from './Landing.DayInTheLife';

describe('DayInTheLife', () => {
  it('renders two cards of five rows under the #for-teachers anchor', async () => {
    const { container } = await render(<DayInTheLife />);

    expect(container.querySelector('#for-teachers')).not.toBeNull();
    expect(screen.getAllByRole('list')).toHaveLength(2);
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
    expect(screen.getAllByText('2:10p')).toHaveLength(2);
  });

  it('keeps Polish times in 24h format', () => {
    const { time0, time2, time4 } = plMessages.Landing.dayInTheLife;
    expect([time0, time2, time4]).toEqual(['7:45', '14:10', '21:30']);
  });
});

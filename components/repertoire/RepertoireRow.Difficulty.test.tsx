import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { RepertoireRowDifficulty } from './RepertoireRow.Difficulty';

describe('RepertoireRowDifficulty', () => {
  it('sets a rating, and clears it when the chosen one is pressed again (#3751)', () => {
    const onChange = jest.fn();
    const { rerender } = renderWithIntl(
      <RepertoireRowDifficulty labelId="d" value="" onChange={onChange} />
    );
    const three = () => screen.getAllByRole('button')[2];
    fireEvent.click(three());
    expect(onChange).toHaveBeenLastCalledWith(3);

    rerender(<RepertoireRowDifficulty labelId="d" value={3} onChange={onChange} />);
    expect(three()).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(three());
    expect(onChange).toHaveBeenLastCalledWith('');
  });
});

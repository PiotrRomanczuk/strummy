/** Hero copy for both audiences; the two calls to action never change. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { HeroCopy } from './Landing.Hero.Copy';

const ctas = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'));

describe('HeroCopy', () => {
  it('opens with the teacher copy', () => {
    renderWithIntl(<HeroCopy />);

    expect(screen.getByRole('tab', { name: 'For teachers' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('what were we doing');
    expect(ctas()).toEqual(['/sign-in?demo=true', '/for-teachers']);
  });

  it('swaps to the student copy on the toggle', () => {
    renderWithIntl(<HeroCopy />);
    fireEvent.click(screen.getByRole('tab', { name: 'For students' }));

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('what was I practicing');
    expect(screen.getByText('Free in beta — no card.')).toBeInTheDocument();
    expect(ctas()).toEqual(['/sign-in?demo=true', '/for-teachers']);
  });
});

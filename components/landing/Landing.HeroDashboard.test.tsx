/** The hero mock is fiction, but it has to match the demo studio and read as a real screen. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { HeroDashboard } from './Landing.HeroDashboard';

describe('HeroDashboard', () => {
  it('greets the demo teacher and shows the week and three stat tiles', async () => {
    await render(<HeroDashboard />);

    expect(screen.getByText('Anna')).toBeInTheDocument();
    expect(screen.getByText('Week 17')).toBeInTheDocument();
    expect(screen.getByText('Lessons today')).toBeInTheDocument();
    expect(screen.getByText('Active students')).toBeInTheDocument();
    expect(screen.getByText('Practice streak')).toBeInTheDocument();
    expect(screen.queryByText('Sarah')).not.toBeInTheDocument();
  });
});

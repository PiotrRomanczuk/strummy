import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import RecordingPathLoading from './loading';

it('says in words that the page is loading', () => {
  renderWithIntl(<RecordingPathLoading />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading');
});

import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import { ConnectGoogleButton } from './ConnectGoogleButton';

/**
 * jsdom does not navigate and `window.location` cannot be replaced, so the
 * write to `location.href` is caught on the object jsdom keeps behind it.
 */
const spyOnNavigation = () => {
  const location = window.location as unknown as Record<symbol, { href: string }>;
  const impl = Object.getOwnPropertySymbols(location).find((s) => s.description === 'impl');
  if (!impl) throw new Error('jsdom location has no implementation object');
  return jest.spyOn(location[impl], 'href', 'set').mockImplementation(() => undefined);
};

describe('ConnectGoogleButton', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends the browser to the Google sign-in route when clicked, not before', () => {
    const navigate = spyOnNavigation();
    render(<ConnectGoogleButton />);
    expect(navigate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Connect Google Calendar' }));

    expect(navigate.mock.calls).toEqual([['/api/auth/google']]);
  });
});

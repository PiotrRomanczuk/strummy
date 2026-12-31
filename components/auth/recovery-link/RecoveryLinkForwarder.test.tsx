import { render } from '@testing-library/react';
import { RecoveryLinkForwarder } from './RecoveryLinkForwarder';

const mockPathname = jest.fn();
jest.mock('next/navigation', () => ({ usePathname: () => mockPathname() }));

const RECOVERY = '#access_token=tok&refresh_token=ref&type=recovery';
const open = jest.fn();

const visit = (pathname: string, hash: string) => {
  mockPathname.mockReturnValue(pathname);
  window.location.hash = hash;
  render(<RecoveryLinkForwarder open={open} />);
};

beforeEach(() => open.mockClear());
afterEach(() => {
  window.location.hash = '';
});

it.each(['/', '/sign-in', '/dashboard'])('takes a reset link from %s to the form', (pathname) => {
  visit(pathname, RECOVERY);
  expect(open.mock.calls).toEqual([[`/reset-password${RECOVERY}`]]);
});

it.each([
  ['the form itself', '/reset-password', RECOVERY],
  ['the page that takes a first password', '/accept-invitation', RECOVERY],
  ['an invite', '/', '#access_token=tok&refresh_token=ref&type=invite'],
  ['a used-up link', '/', '#error=access_denied&error_code=otp_expired'],
  ['a heading', '/', '#pricing'],
  ['no fragment', '/', ''],
])('leaves %s alone', (_what, pathname, hash) => {
  visit(pathname, hash);
  expect(open).not.toHaveBeenCalled();
});

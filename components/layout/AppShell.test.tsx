import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { AppShell } from './AppShell';

let mockPathname = '/for-teachers';
jest.mock('next/navigation', () => ({ usePathname: () => mockPathname }));
jest.mock('@/hooks/useKeyboardViewport', () => ({ useKeyboardViewport: () => undefined }));
jest.mock('sonner', () => ({ Toaster: () => null }));
jest.mock('@/components/navigation', () => ({
  NavigationShell: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="app-chrome">{children}</div>
  ),
}));

const renderSignedIn = (pathname: string) => {
  mockPathname = pathname;
  return render(
    <AppShell user={{ id: 'u1' }} isAdmin={false} isTeacher={false} isStudent>
      <p>page</p>
    </AppShell>
  );
};

describe('AppShell', () => {
  it.each(['/for-teachers', '/fretboard', '/beta', '/privacy'])(
    'adds no app bar above the public page %s',
    (pathname) => {
      renderSignedIn(pathname);

      expect(screen.getByText('page')).toBeInTheDocument();
      expect(screen.queryByTestId('app-chrome')).not.toBeInTheDocument();
    }
  );

  it('keeps the app chrome on the other signed-in pages', () => {
    renderSignedIn('/unsubscribe');

    expect(screen.getByTestId('app-chrome')).toBeInTheDocument();
  });
});

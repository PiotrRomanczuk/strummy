import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { MobilePageShell } from './MobilePageShell';

const mockBack = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ back: mockBack }) }));

const backButton = () => screen.queryByRole('button', { name: /go back/i });

beforeEach(() => mockBack.mockClear());

describe('MobilePageShell', () => {
  it('shows the title as the page heading, with the content and the header actions', () => {
    render(
      <MobilePageShell title="My Lessons" headerActions={<button>Add</button>}>
        <p>content here</p>
      </MobilePageShell>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'My Lessons' })).toBeInTheDocument();
    expect(screen.getByText('content here')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toContainElement(
      screen.getByRole('button', { name: 'Add' })
    );
  });

  it('goes back in history from the back button by default', () => {
    render(<MobilePageShell title="Details">detail</MobilePageShell>);
    fireEvent.click(backButton()!);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('calls onBack instead of going back in history', () => {
    const onBack = jest.fn();
    render(
      <MobilePageShell title="Edit" onBack={onBack}>
        edit
      </MobilePageShell>
    );
    fireEvent.click(backButton()!);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('has no back button when showBack is false', () => {
    render(
      <MobilePageShell title="Home" showBack={false}>
        home
      </MobilePageShell>
    );
    expect(backButton()).not.toBeInTheDocument();
  });

  it('shows the subtitle under the title', () => {
    render(
      <MobilePageShell title="Edit Song" subtitle="Wonderwall">
        form
      </MobilePageShell>
    );
    expect(screen.getByRole('banner')).toHaveTextContent('Edit SongWonderwall');
  });

  it('puts nothing but the title in the header without a subtitle', () => {
    render(<MobilePageShell title="New Song">form</MobilePageShell>);
    expect(screen.getByRole('banner').textContent).toBe('New Song');
  });
});

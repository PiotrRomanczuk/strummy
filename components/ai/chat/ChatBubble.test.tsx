import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { ChatBubble } from '@/components/ai/chat/ChatBubble';

jest.mock('@/app/actions/ai-feedback', () => ({ submitAIFeedback: jest.fn() }));
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => (
    <div data-testid="markdown">
      {children.includes('**') ? <strong>{children.replace(/\*\*/g, '')}</strong> : children}
    </div>
  ),
}));

const at = new Date('2026-12-06T10:00:00Z');

describe('ChatBubble', () => {
  it('renders assistant replies as Markdown with the Strummy AI label', () => {
    renderPolish(
      <ChatBubble
        message={{ role: 'assistant', content: '**Plan na 7 dni**', timestamp: at, id: 'm1' }}
      />
    );
    expect(screen.getByText('Strummy AI')).toBeInTheDocument();
    expect(screen.getByText('Plan na 7 dni').tagName).toBe('STRONG');
    expect(screen.getByRole('button', { name: 'Kopiuj' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ta odpowiedź była pomocna' })).toHaveTextContent(
      'Pomocne'
    );
  });

  it('keeps user messages as plain text', () => {
    renderPolish(
      <ChatBubble message={{ role: 'user', content: '**nie markdown**', timestamp: at }} />
    );
    expect(screen.getByText('**nie markdown**')).toBeInTheDocument();
    expect(screen.queryByTestId('markdown')).not.toBeInTheDocument();
  });

  it('shows "Ponów" only on error bubbles that can be retried', () => {
    const onRetry = jest.fn();
    renderPolish(
      <ChatBubble
        message={{ role: 'assistant', content: 'Przepraszam', isError: true, timestamp: at }}
        onRetry={onRetry}
      />
    );
    screen.getByRole('button', { name: 'Ponów' }).click();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Kopiuj' })).not.toBeInTheDocument();
  });
});

import { screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { AIAssistant } from '@/components/ai/chat/AIAssistant';

jest.mock('next/navigation', () => ({ usePathname: () => '/dashboard/ai/chat' }));

const refreshConversations = jest.fn();
const loadConversation = jest.fn();
const removeConversation = jest.fn();
const sendMessage = jest.fn();
let mockMessages: Array<Record<string, unknown>> = [];

jest.mock('@/components/ai/chat/useAIChat', () => ({
  useAIChat: () => ({
    messages: mockMessages,
    isStreaming: false,
    conversations: [
      { id: 'c1', title: 'Plan ćwiczeń dla Ani', updated_at: '2026-12-06T10:00:00Z' },
      { id: 'c2', title: null, updated_at: '2026-12-04T10:00:00Z' },
    ],
    currentConversationId: 'c1',
    isLoadingConversations: false,
    sendMessage,
    clearChat: jest.fn(),
    loadConversation,
    startNewConversation: jest.fn(),
    removeConversation,
    refreshConversations,
  }),
}));
jest.mock('@/app/actions/ai-feedback', () => ({ submitAIFeedback: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockMessages = [{ role: 'system', content: 'Cześć!', timestamp: new Date() }];
});

describe('AIAssistant', () => {
  it('shows the tabs with Czat active and refreshes conversations on mount', () => {
    renderPolish(<AIAssistant />);
    expect(screen.getByRole('link', { name: 'Czat' })).toHaveAttribute('aria-current', 'page');
    expect(refreshConversations).toHaveBeenCalled();
  });

  it('opens the conversations sheet on a phone and loads a conversation from it', () => {
    renderPolish(<AIAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Rozmowy' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    fireEvent.click(within(dialog).getByText('Rozmowa bez tytułu'));
    expect(loadConversation).toHaveBeenCalledWith('c2');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('gives the back arrow an accessible name', () => {
    renderPolish(<AIAssistant />);
    expect(screen.getByRole('link', { name: 'Wróć do pulpitu' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
  });

  it('resends the last user message from an error bubble', () => {
    mockMessages = [
      { role: 'user', content: 'Pytanie', timestamp: new Date() },
      { role: 'assistant', content: 'Błąd', isError: true, timestamp: new Date() },
    ];
    renderPolish(<AIAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Ponów' }));
    expect(sendMessage).toHaveBeenCalledWith('Pytanie');
  });
});

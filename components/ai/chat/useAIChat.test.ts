/**
 * The chat hook: what goes into the transcript when a message is sent, as the
 * reply streams in, and when it fails. The conversation hook, the stream and the
 * server actions are stood in for; the test plays the stream's callbacks.
 */
import { renderHook, act, waitFor } from '@testing-library/react';

import { getLatestAssistantMessageId } from '@/app/actions/ai-feedback';
import { DEFAULT_AI_MODEL } from '@/lib/ai-models';
import { IntlWrapper, PolishWrapper } from '@/lib/testing/intl-test-utils';
import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';

import { useAIChat } from './useAIChat';

const mockStart = jest.fn();
const mockReset = jest.fn();
const mockStartNewConversation = jest.fn();
const mockClearConversation = jest.fn();
const mockRefreshList = jest.fn();
let mockIsStreaming = false;
type StreamCallbacks = {
  onChunk: (content: string) => void;
  onComplete: () => void;
  onError: (error: Error) => void;
};
let mockStream: StreamCallbacks;

jest.mock('@/hooks/useAIConversation', () => ({
  useAIConversation: () => ({
    conversationId: null,
    conversations: [],
    isLoadingList: false,
    isLoadingConversation: false,
    startNewConversation: mockStartNewConversation,
    clearCurrentConversation: mockClearConversation,
    loadConversation: jest.fn().mockResolvedValue([]),
    removeConversation: jest.fn(),
    refreshConversationList: mockRefreshList,
  }),
}));
jest.mock('@/hooks/useAIStream', () => ({
  useAIStream: (_action: unknown, callbacks: StreamCallbacks) => {
    mockStream = callbacks;
    return { isStreaming: mockIsStreaming, status: 'idle', start: mockStart, reset: mockReset };
  },
}));
jest.mock('@/app/actions/ai', () => ({ generateAIResponseStream: jest.fn() }));
jest.mock('@/app/actions/ai-feedback', () => ({ getLatestAssistantMessageId: jest.fn() }));

const mockMessageId = jest.mocked(getLatestAssistantMessageId);

beforeEach(() => {
  jest.clearAllMocks();
  mockIsStreaming = false;
  mockStartNewConversation.mockResolvedValue({ id: 'conv-1' });
  mockMessageId.mockResolvedValue(null);
});

const renderChat = () => renderHook(() => useAIChat(), { wrapper: IntlWrapper });
type Chat = ReturnType<typeof renderChat>['result'];
const send = (chat: Chat, text: string) => act(async () => chat.current.sendMessage(text));
const last = (chat: Chat) => chat.current.messages[chat.current.messages.length - 1];

describe('useAIChat', () => {
  it('starts with the welcome message alone', () => {
    const { result } = renderChat();
    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]).toMatchObject({
      role: 'system',
      content: enMessages.AI.chatWelcome,
    });
  });

  it("greets in the reader's language", () => {
    const { result } = renderHook(() => useAIChat(), { wrapper: PolishWrapper });
    expect(result.current.messages[0].content).toBe(plMessages.AI.chatWelcome);
    expect(result.current.messages[0].content).toMatch(/^Cześć!/);
  });

  it('opens a conversation and streams the message into it', async () => {
    const { result } = renderChat();
    await send(result, 'How do I practice barre chords?');

    expect(mockStartNewConversation).toHaveBeenCalledWith(DEFAULT_AI_MODEL);
    expect(mockStart).toHaveBeenCalledWith({
      prompt: 'How do I practice barre chords?',
      model: DEFAULT_AI_MODEL,
      conversationId: 'conv-1',
    });
    expect(result.current.messages.slice(1)).toMatchObject([
      { role: 'user', content: 'How do I practice barre chords?' },
      { role: 'assistant', content: '' },
    ]);
  });

  it('writes the reply into the last message as it streams, and gives it its stored id', async () => {
    mockMessageId.mockResolvedValue('message-7');
    const { result } = renderChat();
    await send(result, 'hi');

    act(() => mockStream.onChunk('Start'));
    act(() => mockStream.onChunk('Start slowly.'));
    expect(last(result)).toMatchObject({ role: 'assistant', content: 'Start slowly.' });
    expect(result.current.messages[1].content).toBe('hi');

    expect(mockRefreshList).not.toHaveBeenCalled();
    act(() => mockStream.onComplete());
    await waitFor(() => expect(last(result).id).toBe('message-7'));
    expect(mockRefreshList).toHaveBeenCalled();
    expect(mockMessageId).toHaveBeenCalledWith('conv-1');
    expect(last(result)).toMatchObject({ content: 'Start slowly.' });
    expect(last(result).isError).toBeUndefined();
  });

  it('marks a reply that ends with nothing as an error, with a line saying so', async () => {
    const { result } = renderChat();
    await send(result, 'hi');
    act(() => mockStream.onComplete());

    expect(last(result)).toMatchObject({
      role: 'assistant',
      content: enMessages.AI.chatEmptyReply,
      isError: true,
    });
  });

  it('says the reply failed when the stream breaks, keeping the question', async () => {
    const { result } = renderChat();
    await send(result, 'hi');
    act(() => mockStream.onError(new Error('provider down')));

    expect(result.current.messages).toHaveLength(3);
    expect(result.current.messages[1]).toMatchObject({ role: 'user', content: 'hi' });
    expect(last(result)).toMatchObject({
      role: 'assistant',
      content: enMessages.AI.chatStreamError,
      isError: true,
    });
  });

  it('surfaces the reason when a conversation cannot be started', async () => {
    mockStartNewConversation.mockResolvedValue({
      id: null,
      error: 'This action is not available on test accounts',
    });
    const { result } = renderChat();
    await send(result, 'Hello from demo');

    expect(mockStart).not.toHaveBeenCalled();
    expect(last(result)).toMatchObject({
      role: 'assistant',
      content: 'This action is not available on test accounts',
    });
  });

  it('falls back to generic copy when the failure carries no reason', async () => {
    mockStartNewConversation.mockResolvedValue({ id: null });
    const { result } = renderChat();
    await send(result, 'Hello');

    expect(last(result).content).toMatch(/could not start a conversation/i);
  });

  it('ignores empty messages', async () => {
    const { result } = renderChat();
    await send(result, '   ');

    expect(mockStartNewConversation).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.messages).toHaveLength(1);
  });

  it('sends nothing more while a reply is still streaming', async () => {
    mockIsStreaming = true;
    const { result } = renderChat();
    await send(result, 'and another thing');

    expect(mockStartNewConversation).not.toHaveBeenCalled();
    expect(mockStart).not.toHaveBeenCalled();
    expect(result.current.messages).toHaveLength(1);
  });

  it('clearChat drops the conversation and the stream, leaving the welcome message', async () => {
    const { result } = renderChat();
    await send(result, 'hi');
    act(() => result.current.clearChat());

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0].role).toBe('system');
    expect(mockClearConversation).toHaveBeenCalled();
    expect(mockReset).toHaveBeenCalled();
  });
});

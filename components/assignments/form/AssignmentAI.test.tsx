/**
 * Drafted by local Gemma (gemma3:12b), corrected: mock useAIStream + server action.
 */
import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AssignmentAI } from '@/components/assignments/form/AssignmentAI';
import { useAIStream } from '@/hooks/useAIStream';

const mockStart = jest.fn();
jest.mock('@/hooks/useAIStream', () => ({
  useAIStream: jest.fn(() => ({
    status: 'idle',
    content: '',
    tokenCount: 0,
    error: null,
    reasoning: undefined,
    isStreaming: false,
    isError: false,
    start: mockStart,
    cancel: jest.fn(),
    reset: jest.fn(),
  })),
}));
jest.mock('@/app/actions/ai', () => ({ generateAssignmentStream: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

const baseProps = {
  studentName: 'Emma',
  studentLevel: 'beginner',
  recentSongs: ['Wonderwall'],
  focusArea: 'Strumming',
  duration: '1 week',
  onAssignmentGenerated: jest.fn(),
};

describe('AssignmentAI', () => {
  it('renders the generate button', () => {
    renderWithIntl(<AssignmentAI {...baseProps} />);
    expect(screen.getByText('Generate Assignment')).toBeInTheDocument();
  });

  it('starts streaming when clicked with valid input', () => {
    renderWithIntl(<AssignmentAI {...baseProps} />);
    fireEvent.click(screen.getByText('Generate Assignment'));
    expect(mockStart).toHaveBeenCalledWith(
      expect.objectContaining({
        studentName: 'Emma',
        skillLevel: 'beginner',
        focusArea: 'Strumming',
        timeAvailable: '1 week',
        recentSongs: ['Wonderwall'],
      })
    );
  });

  it('leaves level and time out when the form has none, instead of guessing', () => {
    renderWithIntl(<AssignmentAI {...baseProps} studentLevel={undefined} duration={undefined} />);
    fireEvent.click(screen.getByText('Generate Assignment'));
    const params = mockStart.mock.calls[0][0];
    expect(params).not.toHaveProperty('skillLevel');
    expect(params).not.toHaveProperty('timeAvailable');
  });

  it('disables the button when focusArea is missing', () => {
    renderWithIntl(<AssignmentAI {...baseProps} focusArea="" />);
    expect(screen.getByRole('button', { name: 'Generate Assignment' })).toBeDisabled();
  });

  it('keeps a finished draft in a card and inserts it only on click', () => {
    (useAIStream as jest.Mock).mockReturnValueOnce({
      status: 'complete',
      content: 'Practise Em7 to G slowly.',
      tokenCount: 5,
      error: null,
      isStreaming: false,
      isError: false,
      start: mockStart,
      cancel: jest.fn(),
      reset: jest.fn(),
    });
    const onGenerated = jest.fn();
    renderWithIntl(<AssignmentAI {...baseProps} onAssignmentGenerated={onGenerated} />);
    expect(screen.getByText('Practise Em7 to G slowly.')).toBeInTheDocument();
    expect(onGenerated).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Insert into description' }));
    expect(onGenerated).toHaveBeenCalledWith('Practise Em7 to G slowly.');
    expect(screen.queryByText('Practise Em7 to G slowly.')).not.toBeInTheDocument();
  });

  it('shows an error line when the draft fails', () => {
    (useAIStream as jest.Mock).mockReturnValueOnce({
      status: 'error',
      content: '',
      tokenCount: 0,
      error: new Error('x'),
      isStreaming: false,
      isError: true,
      start: mockStart,
      cancel: jest.fn(),
      reset: jest.fn(),
    });
    renderWithIntl(<AssignmentAI {...baseProps} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not generate a suggestion');
  });
});

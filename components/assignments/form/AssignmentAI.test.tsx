/**
 * Drafted by local Gemma (gemma3:12b), corrected: mock useAIStream + server action.
 */
import { screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AssignmentAI } from '@/components/assignments/form/AssignmentAI';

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
    expect(screen.getByRole('button')).toBeDisabled();
  });
});

/**
 * Picking a student unlocks the analysis and sends that student to the model.
 * The card before a student is picked is covered in AIAssistant.pl.test.tsx.
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { analyzeStudentProgressStream } from '@/app/actions/ai';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { StudentProgressInsights } from './StudentProgressInsights';

jest.mock('@/app/actions/ai', () => ({ analyzeStudentProgressStream: jest.fn() }));

const students = [
  { id: 's1', full_name: 'Emma Stone', email: 'emma@example.com' },
  { id: 's2', full_name: 'John Doe', email: 'john@example.com' },
];

// Radix Select asks for pointer and scroll APIs that jsdom lacks.
beforeAll(() => {
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.releasePointerCapture = () => undefined;
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
});

describe('StudentProgressInsights', () => {
  it('analyses the picked student over the last 30 days', async () => {
    jest.mocked(analyzeStudentProgressStream).mockResolvedValue(
      (async function* () {
        yield 'Steady progress.';
      })()
    );
    const user = userEvent.setup();
    renderWithIntl(<StudentProgressInsights students={students} />);
    const analyze = screen.getByRole('button', { name: 'Analyze Progress' });

    await user.click(screen.getByRole('combobox', { name: 'Student' }));
    await user.click(await screen.findByRole('option', { name: 'John Doe' }));
    expect(analyze).toBeEnabled();
    await user.click(analyze);

    expect(await screen.findByText('Steady progress.')).toBeInTheDocument();
    expect(analyzeStudentProgressStream).toHaveBeenCalledWith({
      studentId: 's2',
      timePeriod: 'Last 30 days',
    });
  });
});

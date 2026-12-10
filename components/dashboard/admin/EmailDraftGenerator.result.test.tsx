import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { EmailDraftGenerator } from '@/components/dashboard/admin/EmailDraftGenerator';

const mockStream = {
  status: 'complete',
  content: '',
  tokenCount: 12,
  error: null,
  reasoning: undefined,
  isStreaming: false,
  isError: false,
  start: jest.fn(),
  cancel: jest.fn(),
  reset: jest.fn(),
};
let mockOnChunk: ((full: string) => void) | undefined;

jest.mock('@/hooks/useAIStream', () => ({
  useAIStream: (_action: unknown, options: { onChunk?: (full: string) => void }) => {
    mockOnChunk = options.onChunk;
    return mockStream;
  },
}));
jest.mock('@/app/actions/ai', () => ({ generateEmailDraftStream: jest.fn() }));

const students = [
  { id: 's1', full_name: 'Emma Stone', email: 'emma@example.com' },
  { id: 's2', full_name: 'Jan Bez Poczty', email: '' },
];

// Radix Select needs pointer APIs jsdom lacks: the student picker is swapped for a native select.
jest.mock('@/components/dashboard/admin/AIStudentSelect', () => ({
  AIStudentSelect: ({
    students,
    value,
    onChange,
  }: {
    students: { id: string; full_name: string | null; email: string }[];
    value: string;
    onChange: (id: string) => void;
  }) => (
    <select aria-label="student" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" />
      {students.map((s) => (
        <option key={s.id} value={s.id}>
          {s.full_name}
        </option>
      ))}
    </select>
  ),
}));

async function pickStudent(name: string) {
  const id = students.find((s) => s.full_name === name)?.id ?? '';
  await userEvent.setup().selectOptions(screen.getByLabelText('student'), id);
}

describe('EmailDraftGenerator result', () => {
  it('uses a Polish placeholder for songs', () => {
    renderPolish(<EmailDraftGenerator students={students} />);
    expect(screen.getByPlaceholderText('np. Wonderwall, Hotel California')).toBeInTheDocument();
  });

  it('offers "Otwórz w poczcie" only when the student has an e-mail', async () => {
    renderPolish(<EmailDraftGenerator students={students} />);
    await pickStudent('Emma Stone');
    act(() => mockOnChunk?.('Cześć Emmo, do zobaczenia!'));
    expect(screen.getByText('Cześć Emmo, do zobaczenia!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kopiuj' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Otwórz w poczcie' })).toBeInTheDocument();
  });

  it('hides "Otwórz w poczcie" for a student without e-mail, keeps "Kopiuj"', async () => {
    renderPolish(<EmailDraftGenerator students={students} />);
    await pickStudent('Jan Bez Poczty');
    act(() => mockOnChunk?.('Cześć Janie!'));
    expect(screen.getByRole('button', { name: 'Kopiuj' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Otwórz w poczcie' })).not.toBeInTheDocument();
  });
});

import { act, fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { AIGenerationHistory } from '@/components/ai/AIGenerationHistory';
import { SEARCH_DEBOUNCE_MS } from '@/components/ai/AIGenerationHistory.Filters';
import { getGenerationTone } from '@/components/ai/ai-generation.helpers';
import { GENERATION_TYPE_LABELS } from '@/types/ai-generation';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => <div>{children}</div>,
}));

const mockGet = jest.fn();
const mockStar = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/app/actions/ai-history', () => ({
  getAIGenerations: (...a: unknown[]) => mockGet(...a),
  toggleAIGenerationStar: (...a: unknown[]) => mockStar(...a),
  deleteAIGeneration: (...a: unknown[]) => mockDelete(...a),
}));

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  generation_type: 'student_progress',
  output_content: `Wynik ${id}`,
  is_successful: true,
  is_starred: false,
  model_id: 'vendor/model-a',
  provider: 'dostawca-a',
  agent_id: 'student-progress',
  input_params: {},
  error_message: null,
  created_at: new Date().toISOString(),
  ...extra,
});

async function renderHistory() {
  renderPolish(<AIGenerationHistory />);
  await screen.findAllByText('Wynik 1');
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ data: [row('1'), row('2')], total: 2 });
  mockStar.mockResolvedValue({ success: true });
  mockDelete.mockResolvedValue({ success: true });
});

describe('getGenerationTone', () => {
  it('maps every type to a v2 tone', () => {
    const tones = Object.keys(GENERATION_TYPE_LABELS).map((type) =>
      getGenerationTone(type as never)
    );
    expect(tones.every((tone) => ['neutral', 'gold', 'success', 'info'].includes(tone))).toBe(true);
    expect(getGenerationTone('email_draft')).toBe('success');
    expect(getGenerationTone('student_progress')).toBe('info');
  });
});

describe('AIGenerationHistory', () => {
  it('shows a skeleton first, then the entries', async () => {
    renderPolish(<AIGenerationHistory />);
    expect(screen.getByTestId('ai-history-skeleton')).toBeInTheDocument();
    expect(await screen.findAllByText('Wynik 1')).not.toHaveLength(0);
    expect(screen.queryByTestId('ai-history-skeleton')).not.toBeInTheDocument();
    // With entries there is nothing for the state card to hold: no empty frame above the list.
    expect(screen.queryByTestId('ai-history-state-card')).not.toBeInTheDocument();
  });

  it('names the author when the entry carries one', async () => {
    mockGet.mockResolvedValue({
      data: [
        row('1', { author: { full_name: 'Anna Przykład', email: 'anna@example.com' } }),
        row('2', { author: { full_name: null, email: 'bez-nazwy@example.com' } }),
        row('3', { author: null }),
        row('4'),
      ],
      total: 4,
    });
    await renderHistory();
    expect(screen.getByText('Autor: Anna Przykład')).toBeInTheDocument();
    expect(screen.getByText('Autor: bez-nazwy@example.com')).toBeInTheDocument();
    expect(screen.getByText('Autor: konto demo')).toBeInTheDocument();
    expect(screen.getAllByText(/^Autor:/)).toHaveLength(3);
  });

  it('keeps the star of an open entry when it was not saved', async () => {
    mockStar.mockResolvedValue({ success: false, error: 'Not found' });
    await renderHistory();
    fireEvent.click(screen.getAllByRole('button', { name: /Wynik 1/ })[0]);
    const dialog = await screen.findByRole('dialog');
    const star = within(dialog).getByRole('button', { name: /gwiazdk/i });
    const label = star.textContent;
    await act(async () => {
      fireEvent.click(star);
    });
    expect(mockStar).toHaveBeenCalledWith('1');
    expect(star).toHaveTextContent(label ?? '');
  });

  it('says the star was not saved when the connection is lost, also in the open entry', async () => {
    mockStar.mockRejectedValue(new TypeError('Failed to fetch'));
    await renderHistory();
    fireEvent.click(screen.getAllByRole('button', { name: /Wynik 1/ })[0]);
    const dialog = await screen.findByRole('dialog');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /gwiazdk/i }));
    });
    expect(within(dialog).getByRole('alert')).toBeInTheDocument();
  });

  it('asks for confirmation before deleting an entry', async () => {
    await renderHistory();
    const card = screen.getAllByTestId('ai-history-row')[0];
    fireEvent.click(within(card).getByRole('button', { name: 'Usuń generowanie' }));
    expect(mockDelete).not.toHaveBeenCalled();
    expect(within(card).getByText('Usunąć?')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: 'Usuń' }));
    });
    expect(mockDelete).toHaveBeenCalledWith('1');
  });

  it('shows the Polish hint, not the server text, when deleting fails', async () => {
    mockDelete.mockResolvedValue({ success: false, error: 'Unauthorized' });
    await renderHistory();
    const card = screen.getAllByTestId('ai-history-row')[0];
    fireEvent.click(within(card).getByRole('button', { name: 'Usuń generowanie' }));
    await act(async () => {
      fireEvent.click(within(card).getByRole('button', { name: 'Usuń' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się usunąć wpisu.');
    expect(screen.queryByText(/Unauthorized/)).not.toBeInTheDocument();
  });

  it('shows a Polish load error with "Ponów" and retries', async () => {
    mockGet.mockResolvedValueOnce({ data: [], total: 0, error: 'Unauthorized' });
    renderPolish(<AIGenerationHistory />);
    expect(await screen.findByText('Nie udało się wczytać historii.')).toBeInTheDocument();
    expect(screen.queryByText('Unauthorized')).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ponów' }));
    });
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('shows the empty state with a link to the tools', async () => {
    mockGet.mockResolvedValue({ data: [], total: 0 });
    renderPolish(<AIGenerationHistory />);
    expect(await screen.findByText('Nie ma jeszcze wyników AI')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Przejdź do narzędzi' })).toHaveAttribute(
      'href',
      '/dashboard/ai'
    );
  });

  it('shows "Wyczyść filtry" when a filter hides everything', async () => {
    await renderHistory();
    mockGet.mockResolvedValue({ data: [], total: 0 });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Oznaczone gwiazdką' }));
    });
    const clear = await screen.findByRole('button', { name: 'Wyczyść filtry' });
    mockGet.mockResolvedValue({ data: [row('1')], total: 1 });
    await act(async () => {
      fireEvent.click(clear);
    });
    expect((await screen.findAllByText('Wynik 1')).length).toBeGreaterThan(0);
  });

  it('shows page N of M with labelled previous/next buttons', async () => {
    mockGet.mockResolvedValue({ data: [row('1')], total: 45 });
    await renderHistory();
    expect(screen.getByText('Strona 1 z 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '← Poprzednia' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Następna →' })).toBeEnabled();
  });
});

describe('AIGenerationHistory list', () => {
  it('renders one DataList row per entry and opens the detail from the content', async () => {
    await renderHistory();
    expect(screen.getAllByTestId('ai-history-row')).toHaveLength(2);
    expect(screen.getByText('Typ')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Wynik 2/ })[0]);
    expect(await screen.findAllByText('Wynik 2')).not.toHaveLength(0);
  });

  it('opens a JSON draft as its readable lines, not braces and codes (#1586 review)', async () => {
    const draft = JSON.stringify({
      lessonTitle: 'Bicie i barré',
      songs: [{ heardTitle: 'Wonderwall', catalogTitle: null, role: 'practiced' }],
      notes: { wentWell: ['Równe bicie'], needsWork: [] },
    });
    mockGet.mockResolvedValue({
      data: [
        row('1'),
        row('3', { generation_type: 'lesson_transcript_draft', output_content: draft }),
      ],
      total: 2,
    });
    await renderHistory();
    fireEvent.click(screen.getAllByRole('button', { name: /Bicie i barré/ })[0]);
    const items = await screen.findAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(
      expect.arrayContaining(['Bicie i barré', 'Wonderwall', 'Równe bicie'])
    );
    expect(screen.queryByText(/practiced|lessonTitle|\{/)).not.toBeInTheDocument();
  });

  it('sorts client-side from the heading button', async () => {
    mockGet.mockResolvedValue({ data: [row('1'), row('2')], total: 2 });
    await renderHistory();
    const heading = screen.getByRole('button', { name: /^Typ/ });
    fireEvent.click(heading);
    expect(heading).toHaveTextContent('↑');
    fireEvent.click(heading);
    expect(heading).toHaveTextContent('↓');
  });
});

describe('search debounce', () => {
  it('queries 300 ms after the last keystroke, not on every character', async () => {
    await renderHistory();
    jest.useFakeTimers();
    mockGet.mockClear();
    const input = screen.getByPlaceholderText('Szukaj w treści...');
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'ak' } });
    act(() => jest.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50));
    expect(mockGet).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith(expect.objectContaining({ search: 'ak' }));
    jest.useRealTimers();
  });
});

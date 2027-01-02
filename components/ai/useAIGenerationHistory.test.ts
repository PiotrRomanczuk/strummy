/**
 * The history hook: which filters it asks for, and what a star or a delete does
 * to the list. Loading and what the screen says: AIGenerationHistory.test.tsx.
 */
import { renderHook, act, waitFor } from '@testing-library/react';

import { useAIGenerationHistory } from './useAIGenerationHistory';

const mockGet = jest.fn();
const mockToggleStar = jest.fn();
const mockDelete = jest.fn();

jest.mock('@/app/actions/ai-history', () => ({
  getAIGenerations: (...a: unknown[]) => mockGet(...a),
  toggleAIGenerationStar: (...a: unknown[]) => mockToggleStar(...a),
  deleteAIGeneration: (...a: unknown[]) => mockDelete(...a),
}));

const row = (id: string) => ({ id, generation_type: 'lesson_notes', is_starred: false });
const FIRST_PAGE = { page: 0, pageSize: 20 };

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ data: [row('1'), row('2')], total: 2, error: null });
  mockToggleStar.mockResolvedValue({ success: true });
  mockDelete.mockResolvedValue({ success: true });
});

const loaded = async () => {
  const hook = renderHook(() => useAIGenerationHistory());
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook.result;
};
const stars = (result: Awaited<ReturnType<typeof loaded>>) =>
  result.current.generations.map((g) => [g.id, g.is_starred]);

describe('useAIGenerationHistory filters', () => {
  it('asks for what was chosen, from the first page again, until they are cleared', async () => {
    const result = await loaded();
    const asked = async (change: () => void) => {
      await act(async () => change());
      return mockGet.mock.calls.at(-1)?.[0];
    };

    expect(mockGet).toHaveBeenLastCalledWith(FIRST_PAGE);
    expect(result.current.hasActiveFilters).toBe(false);
    expect(await asked(() => result.current.setTypeFilter('assignment'))).toEqual({
      ...FIRST_PAGE,
      generationType: 'assignment',
    });
    expect(await asked(() => result.current.setPage(2))).toMatchObject({
      page: 2,
      generationType: 'assignment',
    });
    expect(await asked(() => result.current.setStarredFilter(true))).toEqual({
      ...FIRST_PAGE,
      generationType: 'assignment',
      isStarred: true,
    });
    expect(result.current.hasActiveFilters).toBe(true);
    expect(await asked(() => result.current.clearFilters())).toEqual(FIRST_PAGE);
    expect(result.current.hasActiveFilters).toBe(false);
  });
});

describe('useAIGenerationHistory star and delete', () => {
  it('stars the one entry once the server has saved it', async () => {
    const result = await loaded();
    await act(async () => {
      expect(await result.current.handleToggleStar('1')).toBe(true);
    });

    expect(mockToggleStar).toHaveBeenCalledWith('1');
    expect(stars(result)).toEqual([
      ['1', true],
      ['2', false],
    ]);
    expect(result.current.actionError).toBeNull();
  });

  it('removes a deleted entry and counts one less', async () => {
    const result = await loaded();
    await act(async () => result.current.handleDelete('1'));

    expect(mockDelete).toHaveBeenCalledWith('1');
    expect(result.current.generations.map((g) => g.id)).toEqual(['2']);
    expect(result.current.total).toBe(1);
  });

  const failures = [
    ['is refused', () => Promise.resolve({ success: false })],
    ['never reaches the server', () => Promise.reject(new Error('Failed to fetch'))],
  ] as const;

  it.each(failures)('keeps the star as it was when saving it %s', async (_how, answer) => {
    mockToggleStar.mockImplementation(answer);
    const result = await loaded();
    await act(async () => {
      expect(await result.current.handleToggleStar('1')).toBe(false);
    });

    expect(stars(result)).toEqual([
      ['1', false],
      ['2', false],
    ]);
    expect(result.current.actionError).toBe('star');
  });

  it.each(failures)('keeps the entry and the count when deleting %s', async (_how, answer) => {
    mockDelete.mockImplementation(answer);
    const result = await loaded();
    await act(async () => result.current.handleDelete('1'));

    expect(result.current.generations.map((g) => g.id)).toEqual(['1', '2']);
    expect(result.current.total).toBe(2);
    expect(result.current.actionError).toBe('delete');
  });

  it('forgets the failure after an action that works, a new filter or clearing them', async () => {
    mockDelete.mockResolvedValueOnce({ success: false });
    const result = await loaded();
    await act(async () => result.current.handleDelete('1'));
    await act(async () => {
      await result.current.handleToggleStar('1');
    });
    expect(result.current.actionError).toBeNull();

    mockDelete.mockResolvedValueOnce({ success: false });
    await act(async () => result.current.handleDelete('1'));
    await act(async () => result.current.setTypeFilter('assignment'));
    expect(result.current.actionError).toBeNull();

    mockDelete.mockResolvedValueOnce({ success: false });
    await act(async () => result.current.handleDelete('1'));
    expect(result.current.actionError).toBe('delete');
    await act(async () => result.current.clearFilters());
    expect(result.current.actionError).toBeNull();
  });
});

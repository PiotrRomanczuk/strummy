import { act, renderHook } from '@testing-library/react';
import { toast } from 'sonner';

import { duplicateSongAction } from '@/app/actions/songs';
import { useDuplicateSong } from './SongHero.useDuplicateSong';

jest.mock('@/app/actions/songs', () => ({ duplicateSongAction: jest.fn() }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

describe('useDuplicateSong', () => {
  it.each([
    ['the connection is lost', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the copy is refused', () => Promise.resolve({ success: false, error: 'Server words' })],
  ])('unlocks and says so when %s', async (_name, answer) => {
    jest.mocked(duplicateSongAction).mockImplementation(answer);
    const { result } = renderHook(() => useDuplicateSong('song-1'));

    await act(() => result.current.duplicate());

    expect(result.current.isDuplicating).toBe(false);
    expect(toast.error).toHaveBeenCalledWith('duplicateSongError');
  });
});

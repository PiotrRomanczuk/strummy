import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { toast } from 'sonner';

import { PolishWrapper } from '@/lib/testing/intl-test-utils';
import { AVATAR_COLORS } from '@/schemas/StudentIntakeSchema';
import { useCreateStudentForm } from './useCreateStudentForm';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('sonner', () => ({ toast: { warning: jest.fn() } }));

const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

const wrapper = ({ children }: { children: ReactNode }) => (
  <PolishWrapper>{children}</PolishWrapper>
);
const submitEvent = { preventDefault: jest.fn() } as unknown as React.FormEvent;

beforeEach(() => jest.clearAllMocks());

describe('useCreateStudentForm', () => {
  it('validates in Polish: missing name and a malformed e-mail', () => {
    const { result } = renderHook(() => useCreateStudentForm(true), { wrapper });
    act(() => result.current.setField('studentEmail', 'emilia.j@'));
    act(() => result.current.handleSubmit(submitEvent));

    expect(result.current.errors.fullName).toBe('Podaj imię i nazwisko.');
    expect(result.current.errors.studentEmail).toBe('To nie wygląda na adres e-mail.');
    expect(result.current.error).toBe('Popraw zaznaczone pola.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires a level', () => {
    const { result } = renderHook(() => useCreateStudentForm(true), { wrapper });
    act(() => result.current.setField('fullName', 'Emilia Jankowska'));
    act(() => result.current.setField('skillLevel', '' as never));
    act(() => result.current.handleSubmit(submitEvent));

    expect(result.current.errors.skillLevel).toBe('Wybierz poziom.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the POST /api/users payload exactly as before the redesign', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'abc' }) });
    const { result } = renderHook(() => useCreateStudentForm(true), { wrapper });
    act(() => result.current.setField('fullName', ' Emilia Jankowska '));
    act(() => result.current.setField('studentEmail', 'emilia.j@example.com'));
    act(() => result.current.setField('phone', '600 100 200'));
    act(() => result.current.setField('lessonTime', '17:00'));
    act(() => result.current.setField('lessonRate', '120'));
    act(() => result.current.handleSubmit(submitEvent));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/users');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      email: '',
      full_name: 'Emilia Jankowska',
      inviteEmail: 'emilia.j@example.com',
      phone: '600 100 200',
      isStudent: true,
      isShadow: true,
      instrument: 'Guitar',
      skillLevel: 'beginner',
      avatarColor: AVATAR_COLORS[0],
      lessonDayOfWeek: 4,
      lessonTimeLocal: '17:00',
      lessonDurationMinutes: 45,
      lessonRate: 120,
      billingCycle: 'monthly',
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users/abc'));
  });

  it('marks the e-mail when the address already has a profile, and saves once it is changed', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ error: 'A profile with this address already exists' }),
    });
    const { result } = renderHook(() => useCreateStudentForm(true), { wrapper });
    act(() => result.current.setField('fullName', 'Emilia Jankowska'));
    act(() => result.current.setField('studentEmail', 'emilia.j@example.com'));
    act(() => result.current.handleSubmit(submitEvent));

    await waitFor(() =>
      expect(result.current.errors.studentEmail).toMatch(/^Ten adres ma już profil w Strummy\./)
    );
    expect(result.current.error).toBe('Popraw zaznaczone pola.');
    expect(mockPush).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'abc' }) });
    act(() => result.current.setField('studentEmail', ''));
    expect(result.current.errors.studentEmail).toBeUndefined();
    act(() => result.current.handleSubmit(submitEvent));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users/abc'));
  });

  it.each([
    ['name', 'o tym samym imieniu i nazwisku: Emilia Jankowska'],
    ['phone', 'z tym samym numerem telefonu: Emilia Jankowska'],
  ])('warns about a student with the same %s and still opens the new one', async (sameBy, text) => {
    const possibleDuplicate = { id: 'old', fullName: 'Emilia Jankowska', sameBy };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'abc', possibleDuplicate }),
    });
    const { result } = renderHook(() => useCreateStudentForm(true), { wrapper });
    act(() => result.current.setField('fullName', 'Emilia Jankowska'));
    act(() => result.current.handleSubmit(submitEvent));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users/abc'));
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining(text), expect.anything());
  });

  it('shows the Polish save error and never the API text', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: 'Failed to insert' }) });
    const { result } = renderHook(() => useCreateStudentForm(true), { wrapper });
    act(() => result.current.setField('fullName', 'Emilia Jankowska'));
    act(() => result.current.handleSubmit(submitEvent));

    await waitFor(() =>
      expect(result.current.error).toBe('Nie udało się dodać ucznia. Spróbuj ponownie.')
    );
    expect(mockPush).not.toHaveBeenCalled();
  });
});

import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';

import { PolishWrapper } from '@/lib/testing/intl-test-utils';
import type { EditableUser } from './user-edit-form.types';
import { useUserEditForm } from './useUserEditForm';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

const wrapper = ({ children }: { children: ReactNode }) => (
  <PolishWrapper>{children}</PolishWrapper>
);

const makeUser = (over: Partial<EditableUser> = {}): EditableUser => ({
  id: 'u1',
  fullName: 'Anna Kowalska',
  email: 'anna@example.test',
  phone: null,
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isActive: true,
  studentStatus: 'active',
  studentEmail: null,
  skillLevel: 'beginner',
  instrument: 'Guitar',
  startDate: null,
  avatarColor: null,
  parentName: null,
  parentEmail: null,
  lessonDayOfWeek: 2,
  lessonTimeLocal: '16:00:00',
  lessonDurationMinutes: 45,
  lessonRate: 120,
  billingCycle: 'monthly',
  goals: null,
  ...over,
});

beforeEach(() => jest.clearAllMocks());

describe('useUserEditForm', () => {
  it('blocks saving without a name and says so in Polish', async () => {
    const { result } = renderHook(() => useUserEditForm(makeUser({ fullName: null })), {
      wrapper,
    });
    await act(() => result.current.save());

    expect(result.current.errors.fullName).toBe('Podaj imię i nazwisko.');
    expect(result.current.error).toBe('Popraw zaznaczone pola.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires a name from a non-student too, and a level from a student', async () => {
    const plain = renderHook(
      () => useUserEditForm(makeUser({ isStudent: false, fullName: '  ' })),
      { wrapper }
    );
    await act(() => plain.result.current.save());
    expect(plain.result.current.errors.fullName).toBe('Podaj imię i nazwisko.');

    const student = renderHook(() => useUserEditForm(makeUser()), { wrapper });
    act(() => student.result.current.setField('skillLevel', '' as never));
    await act(() => student.result.current.save());
    expect(student.result.current.errors.skillLevel).toBe('Wybierz poziom.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not validate the hidden account e-mail', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useUserEditForm(makeUser({ studentEmail: 'broken@' })), {
      wrapper,
    });
    await act(() => result.current.save());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows our own Polish message when the API refuses, not its English text', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: 'Failed to save' }) });
    const { result } = renderHook(() => useUserEditForm(makeUser()), { wrapper });
    await act(() => result.current.save());

    expect(result.current.error).toBe('Nie udało się zapisać zmian. Spróbuj ponownie.');
    expect(result.current.saved).toBe(false);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('also reports a network failure in Polish', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useUserEditForm(makeUser()), { wrapper });
    await act(() => result.current.save());
    expect(result.current.error).toBe('Nie udało się zapisać zmian. Spróbuj ponownie.');
  });

  it('saves a trimmed name; a teacher sends no role flags and no rate', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useUserEditForm(makeUser(), false), { wrapper });
    act(() => result.current.setField('fullName', '  Anna Nowak '));
    await act(() => result.current.save());

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.full_name).toBe('Anna Nowak');
    expect(body).not.toHaveProperty('isAdmin');
    expect(body).not.toHaveProperty('isActive');
    expect(body).not.toHaveProperty('lessonRate');
    expect(body).not.toHaveProperty('billingCycle');
    expect(result.current.saved).toBe(true);
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('clears a field error when the field is edited', async () => {
    const { result } = renderHook(() => useUserEditForm(makeUser({ fullName: '' })), { wrapper });
    await act(() => result.current.save());
    expect(result.current.errors.fullName).toBeDefined();
    act(() => result.current.setField('fullName', 'A'));
    expect(result.current.errors.fullName).toBeUndefined();
  });
});

describe('useUserEditForm: the rate per lesson', () => {
  it('saves a rate typed with a decimal comma', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useUserEditForm(makeUser()), { wrapper });
    act(() => result.current.setField('lessonRate', '120,50'));
    await act(() => result.current.save());

    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).lessonRate).toBe(120.5);
    expect(result.current.saved).toBe(true);
  });

  // It used to answer "✓ Saved" and keep the old rate.
  it('does not save a rate it cannot read, and says so at the field', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useUserEditForm(makeUser()), { wrapper });
    act(() => result.current.setField('lessonRate', '120 za godzinę'));
    await act(() => result.current.save());

    expect(result.current.errors.lessonRate).toBe('Podaj kwotę, np. 120 albo 120,50.');
    expect(result.current.saved).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('useUserEditForm: clearing a field', () => {
  it('sends null for a text field that had a value and was emptied', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const user = makeUser({ parentName: 'Guardian', parentEmail: 'g@example.test', goals: 'Goal' });
    const { result } = renderHook(() => useUserEditForm(user), { wrapper });
    act(() => {
      result.current.setField('parentName', '');
      result.current.setField('parentEmail', '  ');
      result.current.setField('goals', '');
      result.current.setField('lessonTime', '');
    });
    await act(() => result.current.save());

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({
      parentName: null,
      parentEmail: null,
      goals: null,
      lessonTimeLocal: null,
    });
    // untouched and never-filled fields are not cleared
    expect(body.lessonRate).toBe(120);
    expect(body).not.toHaveProperty('startDate');
  });

  it('clears a field that was filled and saved earlier in the same visit', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useUserEditForm(makeUser({ goals: null })), { wrapper });
    act(() => result.current.setField('goals', 'Play a song'));
    await act(() => result.current.save());
    act(() => result.current.setField('goals', ''));
    await act(() => result.current.save());

    const first = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(first.goals).toBe('Play a song');
    expect(second.goals).toBeNull();
  });

  it('does not move the comparison point when a save fails', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useUserEditForm(makeUser({ goals: 'Goal' })), { wrapper });
    act(() => result.current.setField('goals', ''));
    await act(() => result.current.save());
    await act(() => result.current.save());

    const second = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(second.goals).toBeNull();
  });
});

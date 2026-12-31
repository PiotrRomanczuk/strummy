import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { toast } from 'sonner';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { CourseDetailMore } from './CourseDetail.More';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: mockRefresh }),
}));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const mockUpdate = jest.fn();
jest.mock('@/app/dashboard/theory/actions', () => ({
  updateTheoryCourse: (...a: unknown[]) => mockUpdate(...a),
  deleteTheoryCourse: jest.fn(),
}));

const openMenu = async () => {
  renderPolish(
    <CourseDetailMore
      courseId="c-1"
      title="Rytm"
      description={null}
      coverImageUrl={null}
      level="beginner"
      isPublished
      chapterCount={6}
      studentCount={4}
    />
  );
  await userEvent.click(screen.getByRole('button', { name: 'Więcej działań' }));
};

beforeEach(() => jest.clearAllMocks());

describe('CourseDetailMore (pl)', () => {
  it('a lost connection says so and unlocks the menu', async () => {
    mockUpdate.mockRejectedValue(new TypeError('Failed to fetch'));
    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Cofnij publikację' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Nie udało się zmienić publikacji. Spróbuj ponownie.'
      )
    );
    expect(screen.getByRole('button', { name: 'Więcej działań' })).toBeEnabled();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('"Delete course…" asks first', async () => {
    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Usuń kurs…' }));
    expect(await screen.findByText('Usunąć kurs?')).toBeInTheDocument();
  });
});

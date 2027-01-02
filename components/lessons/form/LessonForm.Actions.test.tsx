import { fireEvent, screen } from '@testing-library/react';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { LessonFormActions } from './LessonForm.Actions';

describe('LessonFormActions', () => {
  it.each([
    ['a new lesson', false, 'Create lesson', 'Creating…'],
    ['a saved lesson', true, 'Save changes', 'Saving…'],
  ])(
    'names the button for %s, and what it is doing once pressed',
    (_what, isEditing, ready, busy) => {
      const props = { onCancel: jest.fn(), isEditing };
      const { rerender } = renderWithIntl(<LessonFormActions {...props} isSubmitting={false} />);
      expect(screen.getByRole('button', { name: ready })).toBeEnabled();

      rerender(<LessonFormActions {...props} isSubmitting />);
      expect(screen.getByRole('button', { name: busy })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    }
  );

  it('cancels without submitting the form around it', () => {
    const onCancel = jest.fn();
    const onSubmit = jest.fn();
    renderWithIntl(
      <form onSubmit={onSubmit}>
        <LessonFormActions isSubmitting={false} onCancel={onCancel} />
      </form>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

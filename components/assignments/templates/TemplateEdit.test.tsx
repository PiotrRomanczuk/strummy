/** Template form: action error codes, a rejected call and success. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { TemplateEdit } from './TemplateEdit';

const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/app/actions/assignment-templates', () => ({
  createAssignmentTemplate: (...args: unknown[]) => mockCreate(...args),
  updateAssignmentTemplate: (...args: unknown[]) => mockUpdate(...args),
  deleteAssignmentTemplate: (...args: unknown[]) => mockDelete(...args),
}));

const INITIAL = { id: 'tpl-1', title: 'Scales', description: null, checklist: [] };

function save() {
  fireEvent.click(screen.getByRole('button', { name: /create template|save changes/i }));
}

describe('TemplateEdit', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the template message for an error code and unlocks the form', async () => {
    mockUpdate.mockResolvedValue({ error: 'not_found' });
    renderWithIntl(<TemplateEdit mode="edit" teacherId="t-1" initial={INITIAL} />);
    save();
    expect(await screen.findByText('This template was not found.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows the fallback when the call is rejected and unlocks the form', async () => {
    mockCreate.mockRejectedValue(new Error('network'));
    renderWithIntl(<TemplateEdit mode="create" teacherId="t-1" />);
    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Arpeggios' } });
    save();
    expect(await screen.findByText('Failed to save template')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create template/i })).toBeEnabled();
  });

  it('goes back to the template list after a successful save', async () => {
    mockCreate.mockResolvedValue({ templateId: 'tpl-2' });
    renderWithIntl(<TemplateEdit mode="create" teacherId="t-1" />);
    fireEvent.change(screen.getByLabelText(/title/i), { target: { value: 'Arpeggios' } });
    save();
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/assignments/templates'));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Arpeggios', teacher_id: 't-1' })
    );
  });

  it('refuses to save a blank step instead of dropping it with its exercise link', () => {
    const blank = { id: 'c0', text: ' ', done: false, song_id: 'ex1' };
    renderWithIntl(
      <TemplateEdit mode="edit" teacherId="t-1" initial={{ ...INITIAL, checklist: [blank] }} />
    );
    save();
    expect(mockUpdate).not.toHaveBeenCalled();
    const input = screen.getByLabelText('Checklist item 1');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'Warm up' } });
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('shows the delete fallback when deleting is rejected', async () => {
    mockDelete.mockRejectedValue(new Error('network'));
    renderWithIntl(<TemplateEdit mode="edit" teacherId="t-1" initial={INITIAL} />);
    fireEvent.click(screen.getByRole('button', { name: /^delete/i }));
    fireEvent.click(await screen.findByRole('button', { name: /^delete/i, hidden: false }));
    expect(await screen.findByText('Failed to delete template')).toBeInTheDocument();
  });
});

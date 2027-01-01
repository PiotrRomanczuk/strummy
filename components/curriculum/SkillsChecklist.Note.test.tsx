import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';

import { upsertStudentSkill } from '@/app/actions/student-skills';
import { SkillNoteEditor } from './SkillsChecklist.Note';
import { useSkillAssessment } from './useSkillAssessment';

jest.mock('@/app/actions/student-skills', () => ({ upsertStudentSkill: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));

describe('a skill that cannot be saved', () => {
  it('unlocks the checklist and reports it when the connection is lost', async () => {
    jest.mocked(upsertStudentSkill).mockRejectedValue(new TypeError('Failed to fetch'));
    const { result } = renderHook(() => useSkillAssessment('student-1', []));

    await act(() => result.current.updateStatus('skill-1', 'mastered'));

    expect(result.current.isUpdating).toBe(false);
    expect(result.current.error).toBe('skillSaveError');
  });

  it('keeps the typed note open', async () => {
    const onSave = jest.fn().mockResolvedValue(false);
    render(<SkillNoteEditor skillName="Chords" note="" isSaving={false} onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'skillNoteAdd: Chords' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Slowly' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'skillNoteSave: Chords' }));
    });

    expect(screen.getByRole('textbox')).toHaveValue('Slowly');
  });
});

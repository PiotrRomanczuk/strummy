/**
 * Regression for the teacher's edit mode (`canEdit`) and the student's
 * read-only rows, after the design v2 restyle. The checklist is shared between
 * `/dashboard/my-skills` and the teacher's student card; a restyle must not
 * take the status select or the note editor away from the teacher.
 */
import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import { upsertStudentSkill } from '@/app/actions/student-skills';
import { SkillsChecklist } from './SkillsChecklist';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
jest.mock('@/app/actions/student-skills', () => ({
  upsertStudentSkill: jest.fn().mockResolvedValue({}),
}));

const STUDENT_ID = 'aaaaaaaa-1111-4111-8111-111111111111';

const skill: Skill = {
  id: 'skill-1',
  name: 'Open chords',
  category: 'Chords',
  description: null,
  level: 'beginner',
  lesson_group: 3,
  created_at: null,
  updated_at: null,
};

const assessment = (status: StudentSkill['status'], notes: string | null): StudentSkill =>
  ({
    id: 'ss-1',
    student_id: STUDENT_ID,
    skill_id: skill.id,
    status,
    notes,
    last_assessed_at: null,
    created_at: null,
    updated_at: null,
    skill,
  }) as StudentSkill;

const renderChecklist = (canEdit: boolean, student = false) =>
  renderWithIntl(
    <SkillsChecklist
      studentId={STUDENT_ID}
      studentSkills={[assessment('progressing', 'Watch the thumb.')]}
      availableSkills={[skill]}
      canEdit={canEdit}
      variant={student ? 'student' : 'teacher'}
      assessedOnly={student}
    />
  );

beforeAll(() => {
  // Radix Select reads these from the DOM; jsdom has none.
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => undefined;
  Element.prototype.releasePointerCapture = () => undefined;
  Element.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => jest.clearAllMocks());

describe('teacher edit mode', () => {
  it('offers a status select and saves a changed status', async () => {
    renderChecklist(true);

    const select = screen.getByRole('combobox', { name: 'Skills: Open chords' });
    expect(select).toHaveTextContent('Progressing');

    await userEvent.click(select);
    await userEvent.click(await screen.findByRole('option', { name: 'Mastered' }));

    expect(upsertStudentSkill).toHaveBeenCalledWith(STUDENT_ID, 'skill-1', 'mastered', undefined);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('opens the note editor and saves the note with the current status', async () => {
    renderChecklist(true);

    await userEvent.click(screen.getByLabelText('Edit note: Open chords'));
    const box = screen.getByLabelText('Note: Open chords');
    await userEvent.clear(box);
    await userEvent.type(box, 'Slower.');
    await userEvent.click(screen.getByLabelText('Save: Open chords'));

    expect(upsertStudentSkill).toHaveBeenCalledWith(
      STUDENT_ID,
      'skill-1',
      'progressing',
      'Slower.'
    );
  });
});

describe('student read-only row', () => {
  it('shows a status badge, the category and the note, and no controls', () => {
    renderChecklist(false, true);

    const row = screen.getByTestId('skill-row');
    expect(within(row).getByText('Open chords')).toBeInTheDocument();
    expect(within(row).getByText('Chords')).toBeInTheDocument();
    expect(within(row).getByText('Watch the thumb.')).toBeInTheDocument();
    expect(within(row).getByText('Progressing')).toHaveAttribute('data-status', 'progressing');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/note: Open chords/i)).not.toBeInTheDocument();
  });

  it('lays the row out in a column on a phone: no fixed 160 px column', () => {
    renderChecklist(false, true);

    const row = screen.getByTestId('skill-row');
    expect(row.className).toContain('grid-cols-[1fr_auto]');
    expect(row.className).not.toContain('160px');
    expect(screen.getByText('Open chords').className).toContain('col-span-2');
  });
});

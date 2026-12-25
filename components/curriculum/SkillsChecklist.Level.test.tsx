import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import { SkillsChecklistLevel } from './SkillsChecklist.Level';

const skill: Skill = {
  id: 'a',
  name: 'Open chords',
  category: 'Chords',
  description: null,
  level: 'beginner',
  lesson_group: 1,
  created_at: null,
  updated_at: null,
};
const mastered = { id: 'ss-a', skill_id: 'a', status: 'mastered' } as StudentSkill;

const renderLevel = (assessedOnly: boolean) =>
  renderWithIntl(
    <SkillsChecklistLevel
      skills={[skill]}
      studentSkills={[mastered]}
      canEdit={!assessedOnly}
      isUpdating={false}
      onUpdate={jest.fn()}
      level="beginner"
      assessedOnly={assessedOnly}
    />
  );

describe('SkillsChecklistLevel, milestone lesson without skills (#4164)', () => {
  it('shows the teacher the lesson, its mark and that it has no skills', () => {
    renderLevel(false);
    expect(screen.getByText('Lesson 11')).toBeInTheDocument();
    expect(screen.getByText('Milestone')).toBeInTheDocument();
    expect(screen.getByText('No skills in this lesson yet.')).toBeInTheDocument();
    expect(screen.queryByText('0/0 mastered')).not.toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
  });

  it('does not show it to the student, who sees assessed skills only', () => {
    renderLevel(true);
    expect(screen.getByText('Lesson 1')).toBeInTheDocument();
    expect(screen.queryByText('Milestone')).not.toBeInTheDocument();
  });
});

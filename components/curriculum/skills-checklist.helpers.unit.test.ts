import type { Skill, StudentSkill } from '@/app/actions/student-skills';
import { resolveChecklistEmpty, skillStatusTone } from './skills-checklist.helpers';

const skill = (id: string): Skill => ({
  id,
  name: id,
  category: 'Chords',
  description: null,
  level: 'beginner',
  lesson_group: 1,
  created_at: null,
  updated_at: null,
});

const assessed = (skillId: string): StudentSkill =>
  ({ id: `ss-${skillId}`, skill_id: skillId, status: 'mastered' }) as StudentSkill;

describe('skillStatusTone', () => {
  it('maps statuses to badge tones: neutral, blue, gold, green', () => {
    expect(skillStatusTone('developing')).toBe('neutral');
    expect(skillStatusTone('progressing')).toBe('info');
    expect(skillStatusTone('proficient')).toBe('gold');
    expect(skillStatusTone('mastered')).toBe('success');
    expect(skillStatusTone(null)).toBe('neutral');
  });
});

describe('resolveChecklistEmpty', () => {
  it('student with no assessments at all: the global empty state', () => {
    expect(resolveChecklistEmpty(true, [], [skill('a')])).toBe('student-all');
  });

  it('student, level with no assessments: the student sentence, even for an empty catalog level', () => {
    expect(resolveChecklistEmpty(true, [assessed('a')], [skill('b')])).toBe('level-student');
    // Catalog empty at this level must NOT surface the catalog sentence to a student.
    expect(resolveChecklistEmpty(true, [assessed('a')], [])).toBe('level-student');
  });

  it('student with assessments at the level: no empty state', () => {
    expect(resolveChecklistEmpty(true, [assessed('a')], [skill('a')])).toBeNull();
  });

  it('teacher: only an empty catalog level is empty', () => {
    expect(resolveChecklistEmpty(false, [], [])).toBe('level-catalog');
    expect(resolveChecklistEmpty(false, [], [skill('a')])).toBeNull();
  });
});

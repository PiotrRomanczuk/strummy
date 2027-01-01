import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { createLogger } from '@/lib/logger';
import type { Skill, StudentSkill } from '@/types/StudentSkills';

const log = createLogger('student-skills');

// A list that could not be read is not an empty one: these throw, and the page's error.tsx answers.

export async function getSkills(): Promise<Skill[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('skills')
    .select('*')
    .order('level')
    .order('lesson_group', { nullsFirst: false })
    .order('category')
    .order('name');

  if (error) {
    log.error('Error fetching skills', { code: error.code });
    throw new Error('Could not load the skills');
  }
  return data;
}

export async function getStudentSkills(studentId: string): Promise<StudentSkill[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('student_skills')
    .select('*, skill:skills(*)')
    .eq('student_id', studentId);

  if (error) {
    log.error('Error fetching student skills', { code: error.code });
    throw new Error('Could not load the skills');
  }
  return data;
}

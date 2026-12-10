import { PersonalTaskCreateSchema, PersonalTaskUpdateSchema } from './PersonalTaskSchema';

describe('PersonalTaskSchema', () => {
  it('trims the title and fills status and priority on create', () => {
    expect(PersonalTaskCreateSchema.parse({ title: '  Call parents ' })).toEqual({
      title: 'Call parents',
      status: 'OPEN',
      priority: 'MEDIUM',
    });
    expect(PersonalTaskCreateSchema.safeParse({ title: ' ' }).success).toBe(false);
    expect(PersonalTaskCreateSchema.safeParse({ title: 'x', status: 'DONE' }).success).toBe(false);
  });

  it('updates only the fields given, and only known ones', () => {
    expect(PersonalTaskUpdateSchema.parse({ status: 'COMPLETED' })).toEqual({
      status: 'COMPLETED',
    });
    expect(PersonalTaskUpdateSchema.safeParse({}).success).toBe(false);
    expect(PersonalTaskUpdateSchema.safeParse({ profile_id: 'x' }).success).toBe(false);
    expect(PersonalTaskUpdateSchema.safeParse({ due_date: '2026-12-31' }).success).toBe(true);
  });
});

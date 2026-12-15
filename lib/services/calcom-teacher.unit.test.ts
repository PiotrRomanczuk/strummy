import { resolveCalcomTeacherId } from './calcom-teacher';

const TEACHER_ID = '11111111-1111-4111-8111-111111111111';

function adminReturning(data: unknown) {
  const builder: Record<string, jest.Mock> = {};
  for (const method of ['select', 'eq', 'or', 'is']) builder[method] = jest.fn(() => builder);
  builder.maybeSingle = jest.fn().mockResolvedValue({ data, error: null });
  const from = jest.fn(() => builder);
  return { admin: { from } as never, from, builder };
}

afterEach(() => {
  delete process.env.CALCOM_TEACHER_PROFILE_ID;
});

describe('resolveCalcomTeacherId', () => {
  it('accepts a live teacher or admin profile, checked on profiles', async () => {
    process.env.CALCOM_TEACHER_PROFILE_ID = TEACHER_ID;
    const { admin, from, builder } = adminReturning({ id: TEACHER_ID });
    await expect(resolveCalcomTeacherId(admin)).resolves.toBe(TEACHER_ID);
    expect(from).toHaveBeenCalledWith('profiles');
    expect(builder.or).toHaveBeenCalledWith('is_teacher.eq.true,is_admin.eq.true');
    expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
  });

  it('refuses a profile that is not a live teacher or admin', async () => {
    process.env.CALCOM_TEACHER_PROFILE_ID = TEACHER_ID;
    const { admin } = adminReturning(null);
    await expect(resolveCalcomTeacherId(admin)).rejects.toThrow('is not a teacher or admin');
  });

  it('refuses when the variable is not a profile id', async () => {
    process.env.CALCOM_TEACHER_PROFILE_ID = 'not-a-uuid';
    const { admin, from } = adminReturning({ id: TEACHER_ID });
    await expect(resolveCalcomTeacherId(admin)).rejects.toThrow('is not set to a profile id');
    expect(from).not.toHaveBeenCalled();
  });
});

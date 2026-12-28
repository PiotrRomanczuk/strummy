import {
  actorRoleOf,
  eventParamsOf,
  isNoise,
  targetOf,
  type AuditActor,
} from './admin-audit.helpers';

const person = (flags: Partial<NonNullable<AuditActor>>): AuditActor => ({
  full_name: 'Ada',
  email: 'ada@example.com',
  is_admin: false,
  is_teacher: false,
  is_student: false,
  is_parent: false,
  ...flags,
});

describe('actorRoleOf', () => {
  it.each([
    ['admin', person({ is_admin: true, is_teacher: true })],
    ['teacher', person({ is_teacher: true, is_student: true })],
    ['student', person({ is_student: true, is_parent: true })],
    ['parent', person({ is_parent: true })],
    ['other', person({})],
    ['system', null],
  ])('reads %s from the profile flags', (role, actor) => {
    expect(actorRoleOf(actor)).toBe(role);
  });
});

describe('targetOf', () => {
  it('prefers the delta’s new name over the row’s', () => {
    expect(targetOf({ title: 'Old', new: { title: 'New' } })).toBe('New');
  });
  it('falls back through full_name, email and name', () => {
    expect(targetOf({ email: 'x@example.com' })).toBe('x@example.com');
    expect(targetOf({ name: 'Wonderwall' })).toBe('Wonderwall');
  });
  it('is null without a name or without changes', () => {
    expect(targetOf({ id: '1', title: '' })).toBeNull();
    expect(targetOf(null)).toBeNull();
  });
});

describe('eventParamsOf', () => {
  it('carries the status before and after', () => {
    expect(
      eventParamsOf('status_changed', { old: { status: 'started' }, new: { status: 'mastered' } })
    ).toEqual({ target: null, fromStatus: 'started', toStatus: 'mastered' });
  });
  it('carries only the new status when the old one is missing', () => {
    expect(eventParamsOf('completed', { new: { status: 'COMPLETED' } })).toEqual({
      target: null,
      toStatus: 'COMPLETED',
    });
  });
  it('lists every role flag a role change switched', () => {
    const changes = {
      old: { is_teacher: true },
      new: { is_teacher: false, is_admin: true, full_name: 'Ola' },
    };
    expect(eventParamsOf('role_changed', changes)).toEqual({
      target: 'Ola',
      roleChanges: [
        { role: 'admin', isGranted: true },
        { role: 'teacher', isGranted: false },
      ],
    });
  });
  it('ignores array or scalar deltas', () => {
    expect(eventParamsOf('role_changed', { new: [1] as unknown as object })).toEqual({
      target: null,
    });
  });
});

describe('isNoise', () => {
  it('drops updates that touched nothing but updated_at', () => {
    expect(isNoise('updated', { new: { updated_at: 'x' } })).toBe(true);
    expect(isNoise('updated', { new: {} })).toBe(true);
    expect(isNoise('updated', null)).toBe(true);
  });
  it('keeps a field that was emptied, which only the old side names', () => {
    const changes = { old: { parent_id: 'p1', updated_at: 'x' }, new: { updated_at: 'y' } };
    expect(isNoise('updated', changes)).toBe(false);
  });
  it('drops the sign-in counters unless a person moved them', () => {
    const changes = {
      old: { failed_login_attempts: 5, locked_until: 'x', updated_at: 'x' },
      new: { failed_login_attempts: 0, updated_at: 'y' },
    };
    expect(isNoise('updated', changes, false)).toBe(true);
    expect(isNoise('updated', changes, true)).toBe(false);
    const withPhone = { ...changes, new: { ...changes.new, phone: '1' } };
    expect(isNoise('updated', withPhone, false)).toBe(false);
  });
  it('keeps real updates and every other action', () => {
    expect(isNoise('updated', { new: { title: 'x', updated_at: 'x' } })).toBe(false);
    expect(isNoise('created', null)).toBe(false);
  });
});

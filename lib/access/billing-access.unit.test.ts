import { canManageBilling } from './billing-access';

describe('canManageBilling', () => {
  const original = process.env.NEXT_PUBLIC_ENABLED_MODULES;
  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_ENABLED_MODULES;
    else process.env.NEXT_PUBLIC_ENABLED_MODULES = original;
  });

  it('is the admin and nobody else', () => {
    delete process.env.NEXT_PUBLIC_ENABLED_MODULES;
    expect(canManageBilling({ isAdmin: true })).toBe(true);
    expect(canManageBilling({ isAdmin: false })).toBe(false);
  });

  it('is nobody while the billing module is switched off', () => {
    process.env.NEXT_PUBLIC_ENABLED_MODULES = 'users,songs,lessons';
    expect(canManageBilling({ isAdmin: true })).toBe(false);
  });
});

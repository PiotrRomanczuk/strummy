import { getDeliverableEmail, undeliverableReason } from './recipient';

const real = { is_shadow: false, email: 'ola@example.org', invite_email: null };

describe('getDeliverableEmail', () => {
  it('returns the profile email of a real account', () => {
    expect(getDeliverableEmail(real)).toBe('ola@example.org');
    expect(undeliverableReason(real)).toBeNull();
  });

  it('returns the invite email of an invited shadow', () => {
    const shadow = { is_shadow: true, email: null, invite_email: 'kasia@example.org' };
    expect(getDeliverableEmail(shadow)).toBe('kasia@example.org');
  });

  it('skips an un-invited shadow and a placeholder address', () => {
    const uninvited = { is_shadow: true, email: null, invite_email: null };
    const placeholder = { ...real, email: 'shadow_abc@placeholder.com' };
    expect(getDeliverableEmail(uninvited)).toBeNull();
    expect(getDeliverableEmail(placeholder)).toBeNull();
    expect(undeliverableReason(uninvited)).toMatch(/^skipped_shadow/);
  });

  it('never mails a demo or development account, even with a valid address', () => {
    const demo = { ...real, email: 'zosia@strummy.app', is_development: true };
    expect(getDeliverableEmail(demo)).toBeNull();
    expect(undeliverableReason(demo)).toMatch(/^skipped_demo/);
  });

  it('treats a missing is_development as a real account', () => {
    expect(getDeliverableEmail({ ...real, is_development: null })).toBe('ola@example.org');
  });
});

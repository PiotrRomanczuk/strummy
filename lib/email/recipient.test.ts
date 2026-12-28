import { getDeliverableEmail, undeliverableReason, withheldReason } from './recipient';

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

  it('never falls back from a missing invite address to the other column', () => {
    const shadow = { is_shadow: true, email: 'added@example.org', invite_email: null };
    expect(getDeliverableEmail(shadow)).toBeNull();
    const account = { is_shadow: false, email: null, invite_email: 'invited@example.org' };
    expect(getDeliverableEmail(account)).toBeNull();
  });

  it('gives an address exactly when there is no reason against it, for every combination', () => {
    const addresses = [null, '', 'ola@example.org', 'shadow_abc@placeholder.com'];
    const flags = [true, false, null, undefined];
    let checked = 0;
    for (const is_shadow of [true, false])
      for (const email of addresses)
        for (const invite_email of addresses)
          for (const is_development of flags)
            for (const is_active of flags)
              for (const deleted_at of [null, undefined, '2026-12-24T10:00:00Z']) {
                const used = is_shadow ? invite_email : email;
                const isOpen = is_active !== false && !deleted_at && !is_development;
                const expected = isOpen && used === 'ola@example.org' ? used : null;
                const person = { is_shadow, email, invite_email, is_development };
                const profile = { ...person, is_active, deleted_at };
                expect(getDeliverableEmail(profile)).toBe(expected);
                expect(undeliverableReason(profile) === null).toBe(expected !== null);
                checked += 1;
              }
    expect(checked).toBe(2 * 4 * 4 * 4 * 4 * 3);
  });
});

describe('withheldReason', () => {
  it.each([
    ['a deactivated person', { is_active: false }],
    ['a deleted person', { deleted_at: '2026-12-24T10:00:00Z' }],
  ])('%s gets nothing, and that is the reason even for a demo account', (_who, state) => {
    expect(withheldReason(state)).toMatch(/^skipped_closed/);
    expect(undeliverableReason({ ...real, ...state })).toMatch(/^skipped_closed/);
    expect(undeliverableReason({ ...real, ...state, is_development: true })).toMatch(
      /^skipped_closed/
    );
  });

  it('withholds nothing from an open account, nor from a demo one', () => {
    expect(withheldReason({ is_active: true, deleted_at: null })).toBeNull();
    // A column the caller did not select must not close the account.
    expect(withheldReason({})).toBeNull();
    expect(undeliverableReason({ ...real, is_development: true })).toMatch(/^skipped_demo/);
  });
});

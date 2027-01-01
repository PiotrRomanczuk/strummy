/** @jest-environment node */
import { locksByAddress } from './account-lockout-admin';
import { LOCKOUT_DURATION_MS, MAX_FAILED_ATTEMPTS } from './account-lockout';

const NOW = Date.parse('2027-01-01T12:00:00Z');
/** `count` wrong passwords, a second apart, the newest `age` ms ago; newest first. */
const rows = (identifier: string, count: number, age = 0) =>
  Array.from({ length: count }, (_, i) => ({
    identifier,
    attempted_at: new Date(NOW - age - i * 1000).toISOString(),
  }));
const until = (age: number) =>
  new Date(NOW - age - (MAX_FAILED_ATTEMPTS - 1) * 1000 + LOCKOUT_DURATION_MS).toISOString();

describe('locksByAddress', () => {
  it('names an address locked in one place, also behind an IPv6 address', () => {
    const locks = locksByAddress([...rows('a@x.pl:2001:db8::1', 5), ...rows('b@x.pl:10.0.0.1', 4)]);
    expect([...locks]).toEqual([['a@x.pl', { failures: 5, lockedUntil: until(0) }]]);
  });

  it('does not add up places that are below the limit each', () => {
    const locks = locksByAddress([...rows('a@x.pl:10.0.0.1', 4), ...rows('a@x.pl:10.0.0.2', 4)]);
    expect(locks.size).toBe(0);
  });

  it('counts the locked places together and keeps the later end', () => {
    const later = rows('a@x.pl:10.0.0.1', 5);
    const earlier = rows('a@x.pl:10.0.0.2', 6, 60_000);
    const expected = [['a@x.pl', { failures: 11, lockedUntil: until(0) }]];
    expect([...locksByAddress([...later, ...earlier])]).toEqual(expected);
    expect([...locksByAddress([...earlier, ...later])]).toEqual(expected);
  });
});

/**
 * @jest-environment node
 *
 * Edge cases of secretsMatch (basic cases: secret-compare.test.ts).
 */
import * as crypto from 'node:crypto';
import { secretsMatch } from './secret-compare';

jest.mock('node:crypto', () => {
  const actual = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return { ...actual, timingSafeEqual: jest.fn(actual.timingSafeEqual) };
});

const timingSafeEqual = jest.mocked(crypto.timingSafeEqual);
const value = ['fixture', 'compare', 'x'.repeat(16)].join('-');

describe('secretsMatch — edge cases', () => {
  it('rejects a value that differs only in its first character, in constant time', () => {
    expect(secretsMatch(`y${value.slice(1)}`, value)).toBe(false);
    expect(timingSafeEqual).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['undefined against an empty expected value', undefined, ''],
    ['a value against an empty expected value', value, ''],
  ])('never matches %s', (_label, provided, expected) => {
    expect(secretsMatch(provided, expected)).toBe(false);
    expect(timingSafeEqual).not.toHaveBeenCalled();
  });

  it('compares bytes: an emoji and four ASCII bytes have equal length and still differ', () => {
    expect(Buffer.byteLength('🎸')).toBe(Buffer.byteLength('abcd'));
    expect(secretsMatch('🎸', 'abcd')).toBe(false);
    expect(timingSafeEqual).toHaveBeenCalledTimes(1);
  });

  it('does not normalise Unicode: composed and decomposed é differ', () => {
    expect(secretsMatch('café', 'café')).toBe(false);
  });

  it('handles 100 000-character values without throwing', () => {
    const long = 'x'.repeat(100_000);
    expect(secretsMatch(long, `${long}`)).toBe(true);
    expect(secretsMatch(`${long.slice(0, -1)}y`, long)).toBe(false);
    expect(() => secretsMatch(`${long}x`, long)).not.toThrow();
  });
});

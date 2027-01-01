/**
 * The signed token of the unsubscribe link: it says who and which type, for two
 * years, and nobody can change what it says. What the route does with it:
 * app/api/notifications/unsubscribe/route.rls.test.ts.
 */
import { generateUnsubscribeToken, verifyUnsubscribeToken } from './unsubscribe-token';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_USER_ID = '00000000-0000-4000-8000-000000000002';
const TYPE = 'lesson_reminder_24h';
const DAY = 24 * 60 * 60 * 1000;

const encode = (value: string) => Buffer.from(value).toString('base64url');

describe('unsubscribe token', () => {
  const OLD_ENV = process.env;

  beforeEach(() => {
    process.env = { ...OLD_ENV, UNSUBSCRIBE_TOKEN_SECRET: 'unit-unsubscribe-secret' };
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env = OLD_ENV;
  });

  it('gives back the person and the type it was made for', () => {
    const token = generateUnsubscribeToken(USER_ID, TYPE);

    expect(verifyUnsubscribeToken(token)).toEqual({ userId: USER_ID, type: TYPE });
  });

  // Parts: signature ~ user id ~ type ~ time of issue.
  it.each([
    ['another signature', 0, encode('0'.repeat(64))],
    ['an empty signature', 0, ''],
    ['another person', 1, encode(OTHER_USER_ID)],
    ['another type', 2, encode('lesson_recap')],
    ['a later time of issue', 3, encode(String(Date.now() + DAY))],
  ])('rejects a token with %s put in', (_what, index, value) => {
    const parts = generateUnsubscribeToken(USER_ID, TYPE).split('~');
    parts[index] = value;

    expect(verifyUnsubscribeToken(parts.join('~'))).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const token = generateUnsubscribeToken(USER_ID, TYPE);
    process.env.UNSUBSCRIBE_TOKEN_SECRET = 'another-secret';

    expect(verifyUnsubscribeToken(token)).toBeNull();
  });

  // People act on old mails still in their inbox.
  it.each([
    ['accepts', 729, { userId: USER_ID, type: TYPE }],
    ['rejects', 731, null],
  ])('%s a token %i days old', (_verdict, days, expected) => {
    jest.useFakeTimers({ now: new Date('2030-01-01T00:00:00Z') });
    const token = generateUnsubscribeToken(USER_ID, TYPE);
    jest.setSystemTime(Date.now() + days * DAY);

    expect(verifyUnsubscribeToken(token)).toEqual(expected);
  });

  it.each(['', 'onlyone', 'a~b~c', 'a~b~c~d~e'])('rejects "%s", which is no token', (token) => {
    expect(verifyUnsubscribeToken(token)).toBeNull();
  });

  it('without a secret makes no token and accepts none', () => {
    const token = generateUnsubscribeToken(USER_ID, TYPE);
    process.env.UNSUBSCRIBE_TOKEN_SECRET = '';

    expect(() => generateUnsubscribeToken(USER_ID, TYPE)).toThrow('UNSUBSCRIBE_TOKEN_SECRET');
    expect(verifyUnsubscribeToken(token)).toBeNull();
  });
});

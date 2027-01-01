import { mayChangeAuthored } from './song-content-author';

describe('mayChangeAuthored', () => {
  it('lets the author change their own entry', () => {
    expect(mayChangeAuthored('a', 'a', false)).toBe(true);
  });

  it('refuses another teacher', () => {
    expect(mayChangeAuthored('a', 'b', false)).toBe(false);
  });

  it('lets an admin change any entry, also one with no author', () => {
    expect(mayChangeAuthored('a', 'b', true)).toBe(true);
    expect(mayChangeAuthored(null, 'b', true)).toBe(true);
    expect(mayChangeAuthored(undefined, undefined, true)).toBe(true);
  });

  it.each([
    [null, 'b'],
    [undefined, 'b'],
    ['', 'b'],
    ['a', null],
    ['a', undefined],
    ['', ''],
    [null, null],
  ])('refuses a non-admin when an id is missing (author %p, caller %p)', (author, caller) => {
    expect(mayChangeAuthored(author, caller, false)).toBe(false);
  });
});

import { numberWithinKind } from './recording-number';

const HARD_1 = { id: 'a', kind: 'fragment' } as const;
const WHOLE = { id: 'b', kind: 'full' } as const;
const HARD_2 = { id: 'c', kind: 'fragment' } as const;

it('counts the recordings of one kind in the order given; the only one of its kind has no number', () => {
  const ofSong = [HARD_1, WHOLE, HARD_2];
  expect(ofSong.map((recording) => numberWithinKind(recording, ofSong))).toEqual([1, null, 2]);
});

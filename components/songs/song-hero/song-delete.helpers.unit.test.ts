import { songDeleteMessageKey } from './song-delete.helpers';

describe('songDeleteMessageKey', () => {
  it.each([
    ['Cannot delete song with active lesson assignments', 'deleteInLesson'],
    ['Another teacher uses this song', 'deleteUsedByOthers'],
    ['Failed to delete song', 'deleteFailed'],
  ])('"%s" is shown as %s', (error, key) => {
    expect(songDeleteMessageKey(error)).toBe(key);
  });
});

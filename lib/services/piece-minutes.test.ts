import { pieceMinutes } from './piece-minutes';

const mockFlags = { assignmentExtras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.assignmentExtras;
  },
}));

describe('pieceMinutes', () => {
  afterEach(() => {
    mockFlags.assignmentExtras = false;
  });

  it('ignores a stored target while the daily target is hidden', () => {
    expect(pieceMinutes(30)).toBe(10);
    expect(pieceMinutes(null)).toBe(10);
  });

  it('counts the target when it is shown', () => {
    mockFlags.assignmentExtras = true;
    expect(pieceMinutes(30)).toBe(30);
    expect(pieceMinutes(null)).toBe(10);
  });
});

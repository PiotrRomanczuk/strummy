import { accuracyTone, formatSeconds, formatXp, goalShare } from './quiz-home.helpers';

describe('quiz-home.helpers', () => {
  it('formats XP the Polish way, grouping even four digits', () => {
    expect(formatXp(1340).replace(/\s/g, ' ')).toBe('1 340');
    expect(formatXp(0)).toBe('0');
    expect(formatXp(12500).replace(/\s/g, ' ')).toBe('12 500');
  });

  it('formats seconds with a decimal comma and a dash when empty', () => {
    expect(formatSeconds(3400).replace(/\s/g, ' ')).toBe('3,4 s');
    expect(formatSeconds(12000).replace(/\s/g, ' ')).toBe('12,0 s');
    expect(formatSeconds(null)).toBe('—');
  });

  it('colours accuracy: <60 red, <90 gold, else green', () => {
    expect(accuracyTone(45)).toBe('bad');
    expect(accuracyTone(59)).toBe('bad');
    expect(accuracyTone(60)).toBe('warn');
    expect(accuracyTone(89)).toBe('warn');
    expect(accuracyTone(90)).toBe('good');
    expect(accuracyTone(100)).toBe('good');
  });

  it('clamps the daily goal share to 0–1', () => {
    expect(goalShare(25, 40)).toBeCloseTo(0.625);
    expect(goalShare(60, 40)).toBe(1);
    expect(goalShare(-5, 40)).toBe(0);
  });
});

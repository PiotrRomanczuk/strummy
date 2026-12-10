import { stageBadgeClass } from './student-home-stage.helpers';

const STAGES = ['to_learn', 'started', 'remembered', 'with_author', 'mastered'];

describe('stageBadgeClass', () => {
  it.each(STAGES)('maps %s to a token-only palette', (stage) => {
    const cls = stageBadgeClass(stage);
    expect(cls).toMatch(/var\(--/);
    expect(cls).not.toMatch(/#[0-9a-f]{3,6}/i);
  });

  it('gives every stage its own look', () => {
    expect(new Set(STAGES.map(stageBadgeClass)).size).toBe(STAGES.length);
  });

  it('treats an unknown stage as "to learn"', () => {
    expect(stageBadgeClass('mystery')).toBe(stageBadgeClass('to_learn'));
  });
});

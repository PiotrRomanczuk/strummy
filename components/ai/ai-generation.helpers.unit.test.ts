import { readableLines, truncateContent } from './ai-generation.helpers';

describe('truncateContent', () => {
  it('strips markdown from plain outputs', () => {
    expect(truncateContent('## Notes\n- **Barre** chords')).toBe('Notes Barre chords');
  });

  it('previews a lesson draft by its topic, songs, homework and notes (#1586 review)', () => {
    const draft = JSON.stringify({
      isGuitarLesson: true,
      lessonTitle: 'Bicie i barré',
      songs: [
        {
          heardTitle: 'wonderwal',
          catalogTitle: 'Wonderwall',
          role: 'practiced',
          status: 'started',
          match: { songId: '0b6c2f0e-1d2a-4c3b-9e8f-7a6b5c4d3e2f', title: 'Wonderwall', score: 1 },
        },
      ],
      assignment: { title: 'Zwrotka z metronomem', submissionType: 'self_report' },
      skills: [{ skillName: 'Barré', status: 'developing', skillId: null }],
      notes: { wentWell: ['Równe bicie'], needsWork: ['Zmiana na F'], other: [] },
    });
    expect(truncateContent(draft, 200)).toBe(
      'Bicie i barré · Wonderwall · Zwrotka z metronomem · Równe bicie · Zmiana na F'
    );
  });

  it('drops codes, ids and repeats from any other JSON output', () => {
    const output = JSON.stringify({
      summary: 'Worked on the intro',
      items: [{ id: 'a1', title: 'Wonderwall', status: 'started' }, { title: 'Wonderwall' }],
      songId: '0b6c2f0e-1d2a-4c3b-9e8f-7a6b5c4d3e2f',
    });
    expect(readableLines(output)).toEqual(['Worked on the intro', 'Wonderwall']);
    expect(readableLines('## Plain markdown')).toBeNull();
  });

  it('keeps malformed JSON as it is and truncates long text', () => {
    expect(truncateContent('{not json')).toBe('{not json');
    expect(truncateContent('a'.repeat(130), 120)).toBe(`${'a'.repeat(120)}...`);
  });
});

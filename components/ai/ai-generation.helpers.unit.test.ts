import { truncateContent } from './ai-generation.helpers';

describe('truncateContent', () => {
  it('strips markdown from plain outputs', () => {
    expect(truncateContent('## Notes\n- **Barre** chords')).toBe('Notes Barre chords');
  });

  it('shows the text of a JSON output, not its braces and keys (#3757)', () => {
    const draft = JSON.stringify({
      summary: 'Worked on the intro',
      songs: [{ title: 'Wonderwall', status: 'started' }],
      homework: null,
    });
    expect(truncateContent(draft)).toBe('Worked on the intro · Wonderwall · started');
  });

  it('keeps malformed JSON as it is and truncates long text', () => {
    expect(truncateContent('{not json')).toBe('{not json');
    expect(truncateContent('a'.repeat(130), 120)).toBe(`${'a'.repeat(120)}...`);
  });
});

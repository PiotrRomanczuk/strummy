import type { SuggestSong } from './fields';
import { BATCH_SIZE, suggestBatch, type Ask } from './generate';

const song = (id: string, over: Partial<SuggestSong> = {}): SuggestSong => ({
  id,
  title: `Song ${id}`,
  author: null,
  category: null,
  level: null,
  chords: null,
  tempo: null,
  key: null,
  ...over,
});

const answering = (content: string): jest.MockedFunction<Ask> =>
  jest.fn<ReturnType<Ask>, Parameters<Ask>>().mockResolvedValue({ content });

describe('suggestBatch edge cases', () => {
  it('does not ask the model at all for an empty batch', async () => {
    const ask = answering('[]');
    await expect(suggestBatch('category', [], ask, 'local:x')).resolves.toEqual({
      suggestions: [],
      error: null,
    });
    expect(ask).not.toHaveBeenCalled();
  });

  it('passes the error of the model through and returns no suggestions', async () => {
    const ask = jest.fn<ReturnType<Ask>, Parameters<Ask>>().mockResolvedValue({ error: 'timeout' });
    await expect(suggestBatch('category', [song('a')], ask, 'local:x')).resolves.toEqual({
      suggestions: [],
      error: 'timeout',
    });
  });

  it('passes an empty error message through as an error', async () => {
    const ask = jest.fn<ReturnType<Ask>, Parameters<Ask>>().mockResolvedValue({ error: '' });
    const result = await suggestBatch('category', [song('a')], ask, 'local:x');
    expect(result.error).toBe('');
    expect(result.suggestions).toEqual([]);
  });

  it.each([
    ['an empty reply', ''],
    ['a reply with no JSON', 'I do not know these songs.'],
    ['an empty list', '[]'],
    ['broken JSON', '[{"i":0,"value":"Rock"'],
    ['an object instead of a list', '{"i":0,"value":"Rock","confidence":1}'],
    ['null', 'null'],
    ['brackets in prose around nothing', 'see [1] and [2]'],
  ])('gives no suggestions and no error for %s', async (_name, content) => {
    await expect(suggestBatch('category', [song('a')], answering(content), 's')).resolves.toEqual({
      suggestions: [],
      error: null,
    });
  });

  it.each([
    ['category', 'Rock', 'Pop'],
    ['level', 'beginner', 'advanced'],
    ['author', 'Kult', 'Hey'],
  ] as const)('stamps every %s suggestion with its field and source', async (field, one, two) => {
    const content = JSON.stringify([
      { i: 0, value: one, confidence: 0.9 },
      { i: 1, value: two, confidence: 0.4 },
    ]);
    const result = await suggestBatch(
      field,
      [song('a'), song('b')],
      answering(content),
      'claude:test'
    );
    const shared = { field, reason: null, source: 'claude:test' };
    expect(result.suggestions).toEqual([
      { ...shared, songId: 'a', value: one, confidence: 0.9 },
      { ...shared, songId: 'b', value: two, confidence: 0.4 },
    ]);
  });

  it('keeps the answers for songs that exist and drops indexes outside the batch', async () => {
    const content = JSON.stringify([
      { i: 0, value: 'Rock', confidence: 0.9 },
      { i: -1, value: 'Rock', confidence: 0.9 },
      { i: 1, value: 'Rock', confidence: 0.9 },
      { i: 99, value: 'Rock', confidence: 0.9 },
    ]);
    const result = await suggestBatch('category', [song('a')], answering(content), 's');
    expect(result.suggestions.map((s) => s.songId)).toEqual(['a']);
  });

  it('asks once per call with a system and a user message listing every song of a full batch', async () => {
    const songs = Array.from({ length: BATCH_SIZE }, (_, i) => song(String(i)));
    const ask = answering('[]');
    await suggestBatch('level', songs, ask, 's');
    expect(ask).toHaveBeenCalledTimes(1);
    const [messages] = ask.mock.calls[0];
    expect(messages.map((m) => m.role)).toEqual(['system', 'user']);
    expect(messages[1].content.split('\n').filter((line) => /^\d+\. /.test(line))).toHaveLength(
      BATCH_SIZE
    );
  });

  it('does not mutate the songs it was given', async () => {
    const songs = Object.freeze([Object.freeze(song('a', { title: 'Żółć 😀' }))]) as SuggestSong[];
    await expect(suggestBatch('author', songs, answering('[]'), 's')).resolves.toBeDefined();
  });

  it('drops a suggestion equal to the value the song already has', async () => {
    const content = JSON.stringify([{ i: 0, value: 'Rock', confidence: 0.9 }]);
    const result = await suggestBatch(
      'category',
      [song('a', { category: 'Rock' })],
      answering(content),
      's'
    );
    expect(result.suggestions).toEqual([]);
  });
});

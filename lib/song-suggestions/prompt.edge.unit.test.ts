import { CANONICAL_GENRES } from '@/lib/data-quality/song-genres';

import { needsValue, normaliseValue, songChange, type SuggestSong } from './fields';
import { buildMessages, parseAnswer } from './prompt';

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

const reply = (items: unknown[]) => JSON.stringify(items);
const item = (i: number, value: string, confidence = 0.9, extra: Record<string, unknown> = {}) => ({
  i,
  value,
  confidence,
  ...extra,
});

describe('needsValue edge cases', () => {
  it.each([
    ['null', null, true],
    ['empty', '', true],
    ['whitespace', '   ', true],
    ['canonical', 'Pop', false],
    ['canonical with spaces', '  Pop  ', false],
    ['lower case', 'pop', true],
    ['an alias', 'pop/rock', true],
    ['Polish canonical genre', 'Poezja śpiewana', false],
    ['an unknown genre', 'Shoegaze', true],
    // Not a genre, and not to be replaced by one: the app knows an exercise by this category.
    ['the exercise category', 'Ćwiczenia', false],
    ['the other category without recordings', 'Inne', false],
  ])('category %s', (_name, category, expected) => {
    expect(needsValue(song('a', { category }), 'category')).toBe(expected);
  });

  it.each([
    ['null', null, true],
    ['empty', '', true],
    ['set', 'beginner', false],
  ])('level %s', (_name, level, expected) => {
    expect(needsValue(song('a', { level }), 'level')).toBe(expected);
  });

  it.each([
    ['null', null, true],
    ['empty', '', true],
    ['tabs and newlines', '\t\n', true],
    ['a name', 'Kult', false],
  ])('author %s', (_name, author, expected) => {
    expect(needsValue(song('a', { author }), 'author')).toBe(expected);
  });
});

describe('normaliseValue edge cases', () => {
  it.each([
    ['  POP  ', 'Pop'],
    ['poezja ŚPIEWANA', 'Poezja śpiewana'],
    ['', null],
    ['   ', null],
    ['Rock/Pop', null],
    ['Rock, Pop', null],
    ['pop rock', null],
    ['classic rock', 'Classic Rock'],
    ['😀', null],
  ])('category %p becomes %p', (raw, expected) => {
    expect(normaliseValue('category', raw)).toBe(expected);
  });

  it.each([
    [' Starter ', 'starter'],
    ['ADVANCED', 'advanced'],
    ['Beginner\n', 'beginner'],
    ['', null],
    ['expert', null],
    ['2', null],
    ['beginner, intermediate', null],
  ])('level %p becomes %p', (raw, expected) => {
    expect(normaliseValue('level', raw)).toBe(expected);
  });

  it.each([
    ['', null],
    ['   ', null],
    ['UNKNOWN', null],
    ['Unknown', null],
    ['nieznana', null],
    ['Nieznany', null],
    ['  Brak ', null],
    ['N/A', null],
    ['none', null],
    ['-', null],
    ['-----', null],
    ['Unknown Mortal Orchestra', 'Unknown Mortal Orchestra'],
    ['Brakujące Ogniwo', 'Brakujące Ogniwo'],
    ['Łona i Webber', 'Łona i Webber'],
    ['a'.repeat(100), 'a'.repeat(100)],
    ['a'.repeat(101), null],
    [` ${'a'.repeat(100)} `, 'a'.repeat(100)],
  ])('author %p becomes %p', (raw, expected) => {
    expect(normaliseValue('author', raw)).toBe(expected);
  });
});

describe('songChange edge cases', () => {
  it('writes each field into its own column', () => {
    expect(songChange('category', 'Pop')).toEqual({ category: 'Pop' });
    expect(songChange('author', 'Kult')).toEqual({ author: 'Kult' });
    expect(songChange('level', 'advanced')).toEqual({ level: 'advanced' });
  });

  it('refuses a level that is not one of the four', () => {
    expect(() => songChange('level', 'expert')).toThrow();
    expect(() => songChange('level', '')).toThrow();
    expect(() => songChange('level', 'Beginner')).toThrow();
  });
});

describe('buildMessages edge cases', () => {
  const lines = (content: string) => content.split('\n').filter((l) => /^\d+\. /.test(l));

  it('lists no songs for an empty batch and still gives both messages', () => {
    const messages = buildMessages('category', []);
    expect(messages.map((m) => m.role)).toEqual(['system', 'user']);
    expect(lines(messages[1].content)).toEqual([]);
  });

  it('keeps one line per song when a title has newlines, quotes and backslashes', () => {
    const messages = buildMessages('author', [
      song('a', { title: 'Line one\nLine "two" \\ three' }),
      song('b'),
    ]);
    expect(lines(messages[1].content)).toHaveLength(2);
  });

  it('keeps Polish letters and emoji in the song facts', () => {
    const [, user] = buildMessages('author', [song('a', { title: 'Żółta łódź 😀' })]);
    expect(user.content).toContain('Żółta łódź 😀');
  });

  it('tells the model everything it may know about a song', () => {
    const full = {
      author: 'Oasis',
      category: 'Pop',
      chords: 'Em G',
      tempo: 87,
      key: 'Em',
    } as const;
    const [, user] = buildMessages('level', [song('a', full)]);
    expect(lines(user.content)).toEqual([
      '0. {"title":"Song a","artist":"Oasis","current_genre":"Pop","chords":"Em G","tempo":87,"key":"Em"}',
    ]);
  });

  it('leaves out null, undefined and empty facts but keeps a tempo of 0', () => {
    const [, user] = buildMessages('level', [
      song('a', { author: '', category: null, chords: '', tempo: 0, key: null }),
    ]);
    const facts = JSON.parse(lines(user.content)[0].replace(/^\d+\. /, ''));
    expect(facts).toEqual({ title: 'Song a', tempo: 0 });
  });

  it('cuts the chords at 200 characters', () => {
    const [, user] = buildMessages('level', [song('a', { chords: 'Am '.repeat(500) })]);
    const facts = JSON.parse(lines(user.content)[0].replace(/^\d+\. /, ''));
    expect(facts.chords).toHaveLength(200);
  });

  it('numbers the songs from 0 in the order given, so answers can point back', () => {
    const [, user] = buildMessages('author', [song('x'), song('y'), song('z')]);
    expect(lines(user.content).map((l) => l.split('. ')[0])).toEqual(['0', '1', '2']);
  });

  it('asks for JSON, lists the allowed genres and says what the genre is now', () => {
    const [system, user] = buildMessages('category', [song('a', { category: 'rock n roll' })]);
    expect(system.content).toMatch(/JSON only/);
    expect(user.content).toContain(CANONICAL_GENRES.join(', '));
    expect(user.content).toContain('"current_genre":"rock n roll"');
  });

  it('asks for the right thing per field', () => {
    expect(buildMessages('category', [])[1].content).toContain('genre');
    expect(buildMessages('level', [])[1].content).toContain('starter');
    expect(buildMessages('author', [])[1].content).toContain('performer');
  });

  it('does not put the id of a song or anything about a student in the prompt', () => {
    // A row read with more columns than the model may see.
    const row = { title: 'Hello', studentName: 'Ala Example' } as Partial<SuggestSong>;
    const [system, user] = buildMessages('level', [song('secret-id-123', row)]);
    expect(`${system.content}${user.content}`).not.toContain('secret-id-123');
    expect(`${system.content}${user.content}`).not.toContain('Ala Example');
    // The level guide speaks of a guitar student; the genre prompt has no reason to.
    const genre = buildMessages('category', [song('a', row)]).map((m) => m.content);
    expect(genre.join(' ')).not.toMatch(/student/i);
  });
});

describe('parseAnswer edge cases', () => {
  const songs = [song('a'), song('b'), song('c')];

  it.each([
    ['an empty reply', ''],
    ['only whitespace', '  \n '],
    ['an empty list', '[]'],
    ['an object', '{"i":0}'],
    ['a string', '"Rock"'],
    ['unclosed JSON', '[{"i":0,"value":"Rock","confidence":0.9}'],
    ['a closing bracket before an opening one', '] [ '],
    ['a list of numbers', '[1,2,3]'],
  ])('gives nothing for %s', (_name, content) => {
    expect(parseAnswer('category', content, songs)).toEqual([]);
  });

  it('gives nothing for any answer when there are no songs', () => {
    expect(parseAnswer('category', reply([item(0, 'Rock')]), [])).toEqual([]);
  });

  it.each([
    ['negative', -1],
    ['past the batch', 3],
    ['huge', 1e9],
  ])('drops an index that is %s', (_name, i) => {
    expect(parseAnswer('category', reply([item(i, 'Rock')]), songs)).toEqual([]);
  });

  it('keeps the first answer for a song and drops the next ones, whatever their confidence', () => {
    const out = parseAnswer('category', reply([item(0, 'Rock', 0.3), item(0, 'Pop', 1)]), songs);
    expect(out).toEqual([expect.objectContaining({ songId: 'a', value: 'Rock', confidence: 0.3 })]);
  });

  it.each([
    [-5, 0],
    [0, 0],
    [0.5, 0.5],
    [1, 1],
    [1.0001, 1],
    [1e9, 1],
  ])('clamps confidence %p to %p', (confidence, expected) => {
    expect(parseAnswer('category', reply([item(0, 'Rock', confidence)]), songs)[0].confidence).toBe(
      expected
    );
  });

  it.each([
    ['whitespace only', '   ', null],
    ['empty', '', null],
    ['padded', '  Klasyk  ', 'Klasyk'],
    ['Polish letters and emoji', 'Żółć 😀', 'Żółć 😀'],
  ])('reads a reason that is %s', (_name, reason, expected) => {
    expect(
      parseAnswer('category', reply([item(0, 'Rock', 0.9, { reason })]), songs)[0].reason
    ).toBe(expected);
  });

  it('cuts a very long reason at 200 characters and gives null for a missing one', () => {
    const long = parseAnswer(
      'category',
      reply([item(0, 'Rock', 0.9, { reason: 'r'.repeat(10_000) })]),
      songs
    );
    expect(long[0].reason).toHaveLength(200);
    expect(parseAnswer('category', reply([item(0, 'Rock')]), songs)[0].reason).toBeNull();
  });

  it('finds the list inside prose and a code fence', () => {
    const content = `Here you go:\n\`\`\`json\n${reply([item(1, 'rock')])}\n\`\`\`\nHope it helps.`;
    expect(parseAnswer('category', content, songs).map((s) => [s.songId, s.value])).toEqual([
      ['b', 'Rock'],
    ]);
  });

  it('drops a value that is the current value after normalising, such as a different case', () => {
    const current = [song('a', { category: 'Pop' })];
    expect(parseAnswer('category', reply([item(0, 'pop')]), current)).toEqual([]);
  });

  it('drops values Strummy does not store for each field', () => {
    expect(parseAnswer('category', reply([item(0, 'Shoegaze')]), songs)).toEqual([]);
    expect(parseAnswer('level', reply([item(0, 'expert')]), songs)).toEqual([]);
    expect(parseAnswer('author', reply([item(0, 'unknown')]), songs)).toEqual([]);
  });

  it('gives the answers in the order of the reply, not the order of the songs', () => {
    const out = parseAnswer('category', reply([item(2, 'Rock'), item(0, 'Pop')]), songs);
    expect(out.map((s) => s.songId)).toEqual(['c', 'a']);
  });

  it('does not mutate the songs', () => {
    const frozen = Object.freeze([Object.freeze(song('a'))]) as SuggestSong[];
    expect(parseAnswer('author', reply([item(0, 'Kult')]), frozen)).toHaveLength(1);
  });
});

describe('parseAnswer with a broken item in the batch', () => {
  const songs = [song('a'), song('b'), song('c')];

  it.each([
    ['a fractional index', { i: 1.5, value: 'Pop', confidence: 0.5 }],
    ['a null value', { i: 1, value: null, confidence: 0.5 }],
    ['no confidence', { i: 1, value: 'Pop' }],
    ['not an object', 7],
    ['null', null],
  ])('keeps the other suggestions when one has %s', (_name, broken) => {
    const content = reply([item(0, 'Rock'), broken, item(2, 'Pop')]);
    const out = parseAnswer('category', content, songs);
    expect(out.map((s) => [s.songId, s.value])).toEqual([
      ['a', 'Rock'],
      ['c', 'Pop'],
    ]);
  });
});

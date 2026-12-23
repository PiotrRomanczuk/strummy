import { parseId } from './validate-id';

describe('parseId', () => {
  it.each([
    '6f1c1a9e-3b1d-4c7e-9a52-0d2f4b8e7a11',
    // seeded system rows have no RFC version digit; Postgres reads them as uuid all the same
    '00000000-0000-0000-0000-000000000001',
    'A3B81500-0D90-4154-9C7F-2154256083D9',
  ])('accepts %s', (id) => {
    expect(parseId(id, 'User')).toEqual({ ok: true, id });
  });

  it.each(['not-a-uuid', '1', "x'--", '00000000-0000-0000-0000-00000000000g', ' '])(
    'answers 400 for %p',
    async (id) => {
      const parsed = parseId(id, 'User');
      expect(parsed.ok).toBe(false);
      if (parsed.ok) return;
      expect(parsed.response.status).toBe(400);
      expect(await parsed.response.json()).toEqual({ error: 'Invalid user ID' });
    }
  );

  it.each([null, undefined, ''])('asks for a missing id (%p)', async (id) => {
    const parsed = parseId(id, 'Song');
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(await parsed.response.json()).toEqual({ error: 'Song ID is required' });
  });
});

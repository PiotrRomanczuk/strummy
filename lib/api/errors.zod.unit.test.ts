import { z } from 'zod';
import { formatZodErrors, parseZodErrorsFlat, safeParse, handleApiError } from './errors';

jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn(), debug: jest.fn() },
}));

const schema = z.object({ name: z.string().min(2), tags: z.array(z.string()).min(1) });

function failure() {
  const result = schema.safeParse({ name: 'a', tags: [] });
  if (result.success) throw new Error('expected failure');
  return result.error;
}

describe('zod helpers', () => {
  it('formatZodErrors groups messages per field path', () => {
    const details = formatZodErrors(failure());
    expect(Object.keys(details).sort()).toEqual(['name', 'tags']);
  });

  it('parseZodErrorsFlat keeps the first message per field', () => {
    const flat = parseZodErrorsFlat(failure());
    expect(typeof flat.name).toBe('string');
  });

  it('safeParse returns data or a validation ApiError', () => {
    const ok = safeParse(schema, { name: 'ab', tags: ['x'] });
    expect(ok.success).toBe(true);
    const bad = safeParse(schema, {});
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.status).toBe(400);
  });

  it('handleApiError maps a ZodError to VALIDATION_ERROR with details', () => {
    const res = handleApiError(failure());
    expect(res.error).toBe('VALIDATION_ERROR');
    expect(res.details?.name).toBeDefined();
  });
});

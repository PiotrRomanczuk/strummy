import { sortApiKeys } from './api-key-list.helpers';
import type { ApiKey } from './api-key-manager.types';

const key = (name: string, lastUsed: string | null, isActive = true): ApiKey => ({
  id: name,
  name,
  created_at: `2026-11-0${name.length % 9}T00:00:00Z`,
  last_used_at: lastUsed,
  is_active: isActive,
});

const KEYS = [key('Zebra', null), key('Alpha', '2026-12-01T00:00:00Z', false)];
const names = (keys: ApiKey[]) => keys.map((k) => k.name);

describe('sortApiKeys', () => {
  it('sorts by name ascending and, with a minus, descending', () => {
    expect(names(sortApiKeys(KEYS, 'name'))).toEqual(['Alpha', 'Zebra']);
    expect(names(sortApiKeys(KEYS, '-name'))).toEqual(['Zebra', 'Alpha']);
  });

  it('puts a key that was never used first when sorting by last use', () => {
    expect(names(sortApiKeys(KEYS, 'last_used_at'))).toEqual(['Zebra', 'Alpha']);
  });

  it('sorts by status with inactive keys first', () => {
    expect(names(sortApiKeys(KEYS, 'is_active'))).toEqual(['Alpha', 'Zebra']);
  });

  it('keeps the API order for an unknown or empty sort', () => {
    expect(names(sortApiKeys(KEYS, ''))).toEqual(['Zebra', 'Alpha']);
    expect(names(sortApiKeys(KEYS, 'key'))).toEqual(['Zebra', 'Alpha']);
  });

  it('does not reorder the array it was given', () => {
    sortApiKeys(KEYS, '-name');
    expect(names(KEYS)).toEqual(['Zebra', 'Alpha']);
  });
});

import { isProductionRuntime } from './runtime';

describe('isProductionRuntime', () => {
  const original = process.env.NODE_ENV;
  const setEnv = (value: string) => Object.assign(process.env, { NODE_ENV: value });

  afterEach(() => setEnv(original ?? 'test'));

  it.each([
    ['production', true],
    ['development', false],
    ['test', false],
  ])('NODE_ENV=%s → %s', (value, expected) => {
    setEnv(value);
    expect(isProductionRuntime()).toBe(expected);
  });
});

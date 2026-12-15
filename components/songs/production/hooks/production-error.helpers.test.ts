import {
  ProductionApiError,
  productionErrorKey,
  throwProductionError,
} from './production-error.helpers';

const response = (status: number, body: string) =>
  ({ status, json: () => Promise.resolve().then(() => JSON.parse(body)) }) as unknown as Response;

describe('production error helpers', () => {
  it('throws the code an endpoint answered with', async () => {
    const thrown = throwProductionError(response(409, '{"error":"x","code":"conflict"}'));
    await expect(thrown).rejects.toEqual(new ProductionApiError('conflict'));
    await expect(thrown).rejects.toHaveProperty('code', 'conflict');
  });

  it('treats a body that is not JSON by its status', async () => {
    await expect(throwProductionError(response(502, '<html>'))).rejects.toHaveProperty(
      'code',
      'serverError'
    );
  });

  it('gives a translation key for any error, network errors included', () => {
    expect(productionErrorKey(new ProductionApiError('notFound'))).toBe('notFound');
    expect(productionErrorKey(new TypeError('Failed to fetch'))).toBe('serverError');
  });
});

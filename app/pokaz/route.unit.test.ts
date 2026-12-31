/**
 * @jest-environment node
 */
import { GET } from './route';

describe('GET /pokaz', () => {
  it('redirects to the Polish teacher page, marked as a phone call', () => {
    const response = GET();

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe('/for-teachers?source=telefon&lang=pl');
  });
});

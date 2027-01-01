import {
  ANONYMIZED_PROFILE_KEPT,
  PROFILE_ANONYMIZED,
  SHADOW_NOT_UNCLAIMED,
  SHADOW_NOT_YOURS,
  shadowRpcMessage,
} from './shadow-rpc-errors';

describe('shadowRpcMessage', () => {
  it.each([
    [{ code: 'P0001', message: 'x: not your student' }, SHADOW_NOT_YOURS],
    [{ code: 'P0001', message: 'x: not an unclaimed student' }, SHADOW_NOT_UNCLAIMED],
    [{ code: 'AN409', message: 'profile_anonymized: database text' }, PROFILE_ANONYMIZED],
    [{ code: 'AN410', message: 'profiles: database text' }, ANONYMIZED_PROFILE_KEPT],
    [{ code: '23505', message: 'database text' }, 'fallback'],
  ])('maps %j to fixed text', (error, expected) => {
    expect(shadowRpcMessage(error, 'fallback')).toBe(expected);
  });
});

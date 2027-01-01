/**
 * No session from a mail link reaches Sentry. Run against the installed browser SDK,
 * because it adds the page address to what it sends on its own.
 */
import * as Sentry from '@sentry/browser';

import { SENTRY_DATA_COLLECTION } from '@/sentry.data-collection';

import { canRecordSession } from './session-replay';

const SESSION = '#access_token=aaa.bbb.ccc&refresh_token=rrr&type=recovery';

describe('canRecordSession', () => {
  it.each([SESSION, SESSION.replace('recovery', 'invite'), '#refresh_token=rrr'])(
    'is off for a page opened with %s',
    (hash) => expect(canRecordSession(hash)).toBe(false)
  );

  it.each(['', '#', '#chorus', '#error=access_denied&error_code=otp_expired'])(
    'is on for a page opened with "%s"',
    (hash) => expect(canRecordSession(hash)).toBe(true)
  );
});

describe('the client configuration', () => {
  const replay = { name: 'Replay' };
  const init = jest.fn();

  const start = async (hash: string) => {
    window.history.replaceState(null, '', `/reset-password${hash}`);
    jest.resetModules();
    jest.doMock('@sentry/nextjs', () => ({ init, replayIntegration: () => replay }));
    await import('@/instrumentation-client');
    return init.mock.lastCall?.[0].integrations;
  };

  afterAll(() => {
    jest.dontMock('@sentry/nextjs');
    window.history.replaceState(null, '', '/');
  });

  it('records a normal page and not one opened from a mail link', async () => {
    expect(await start('')).toEqual([replay]);
    expect(await start(SESSION)).toEqual([]);
  });
});

describe('the SDK with our data collection settings', () => {
  it('sends an error and its breadcrumbs without the session in the address', async () => {
    window.history.replaceState(null, '', `/reset-password${SESSION}`);
    const sent: Sentry.ErrorEvent[] = [];
    Sentry.init({
      dsn: 'https://key@sentry.example/1',
      dataCollection: SENTRY_DATA_COLLECTION,
      beforeSend: (event) => {
        sent.push(event);
        return null;
      },
    });

    // The form takes the session out of the address; a second link opens in the same tab.
    window.history.replaceState(null, '', '/reset-password');
    window.history.replaceState(null, '', `/reset-password${SESSION}`);
    Sentry.captureException(new Error('on the form'));
    await Sentry.flush(1000);

    expect(sent).toHaveLength(1);
    expect(sent[0].request?.url).toContain('/reset-password');
    expect(sent[0].breadcrumbs?.some(({ category }) => category === 'navigation')).toBe(true);
    expect(JSON.stringify(sent)).not.toMatch(/aaa\.bbb\.ccc|rrr/);
    await Sentry.close();
    window.history.replaceState(null, '', '/');
  });
});

/**
 * @jest-environment node
 */
import { logger } from '@/lib/logger';

import { validateEnv } from './env';

describe('validateEnv', () => {
  const withEnv = (values: Record<string, string | undefined>) => {
    const env: NodeJS.ProcessEnv = { ...process.env, ...values };
    for (const [key, value] of Object.entries(values)) if (value === undefined) delete env[key];
    jest.replaceProperty(process, 'env', env);
  };

  beforeEach(() => {
    jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('only warns about a missing server variable outside production', () => {
    withEnv({ NODE_ENV: 'test', NEXT_PUBLIC_SENTRY_DSN: undefined, CRON_SECRET: undefined });
    expect(() => validateEnv()).not.toThrow();
    expect(logger.warn).toHaveBeenCalledWith(
      '[env] Missing required environment variables: NEXT_PUBLIC_SENTRY_DSN'
    );
  });

  it('refuses production without the cron secret and without any mail transport', () => {
    withEnv({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SENTRY_DSN: 'https://dsn.example.test/1',
      CRON_SECRET: undefined,
      SMTP_HOST: undefined,
      RESEND_API_KEY: undefined,
      GMAIL_USER: undefined,
    });
    expect(() => validateEnv()).toThrow(
      'Missing required production environment variables: CRON_SECRET, RESEND_API_KEY'
    );
  });

  it('accepts production with the cron secret and any one mail transport', () => {
    withEnv({
      NODE_ENV: 'production',
      NEXT_PUBLIC_SENTRY_DSN: 'https://dsn.example.test/1',
      CRON_SECRET: 'not-a-real-secret',
      SMTP_HOST: 'smtp.example.test',
      RESEND_API_KEY: undefined,
      GMAIL_USER: undefined,
    });
    expect(() => validateEnv()).not.toThrow();
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

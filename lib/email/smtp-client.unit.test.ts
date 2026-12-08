/**
 * @jest-environment node
 *
 * Every SMTP transport carries connect / greeting / socket timeouts.
 * nodemailer is mocked (external service): no mail is ever sent.
 */
const createTransport = jest.fn(() => ({ sendMail: jest.fn() }));
jest.mock('nodemailer', () => ({ __esModule: true, default: { createTransport } }));

const ENV_KEYS = ['SMTP_HOST', 'RESEND_API_KEY', 'GMAIL_USER', 'GMAIL_APP_PASSWORD'] as const;
const TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };

async function loadWith(env: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, env);
  jest.resetModules();
  createTransport.mockClear();
  await import('./smtp-client');
  return createTransport.mock.calls[0] as unknown as [Record<string, unknown>];
}

describe('smtp-client timeouts', () => {
  const saved = { ...process.env };
  afterAll(() => {
    process.env = saved;
  });

  it('applies timeouts to the SMTP_HOST transport', async () => {
    const [options] = await loadWith({ SMTP_HOST: 'localhost' });
    expect(options).toMatchObject({ host: 'localhost', ...TIMEOUTS });
  });

  it('applies timeouts to the Resend transport', async () => {
    const [options] = await loadWith({ RESEND_API_KEY: 're_test' });
    expect(options).toMatchObject({ host: 'smtp.resend.com', ...TIMEOUTS });
  });

  it('applies timeouts to the Gmail transport', async () => {
    const [options] = await loadWith({ GMAIL_USER: 'u@example.test', GMAIL_APP_PASSWORD: 'x' });
    expect(options).toMatchObject({ service: 'gmail', ...TIMEOUTS });
  });
});

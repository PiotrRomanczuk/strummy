/** @jest-environment node */
import { createClient } from '@supabase/supabase-js';

// No .env file and no client: the script only ever sees the values set here.
jest.mock('dotenv', () => ({ __esModule: true, default: { config: jest.fn() } }));
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn() }));

const saved = { ...process.env };

async function runScript(url: string) {
  process.env.NEXT_PUBLIC_SUPABASE_URL = url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up-key';
  jest.isolateModules(() => {
    jest.requireActual('./seed-test-user');
  });
  // The script starts itself; wait for its promise chain to settle.
  await new Promise((resolve) => setImmediate(resolve));
}

describe('seed:test-user', () => {
  let exit: jest.SpyInstance;
  let error: jest.SpyInstance;

  beforeEach(() => {
    exit = jest.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (createClient as jest.Mock).mockReset();
  });

  afterAll(() => {
    process.env = saved;
  });

  it.each(['https://db.strummy.online', 'http://192.168.1.75:54321'])(
    'creates no client for %s',
    async (url) => {
      await runScript(url);
      expect(createClient).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('refuses to run') })
      );
      expect(exit).toHaveBeenCalledWith(1);
    }
  );
});

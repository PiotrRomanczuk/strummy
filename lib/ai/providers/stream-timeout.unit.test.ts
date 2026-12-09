/**
 * @jest-environment node
 *
 * A stream request that never answers is aborted after the provider timeout,
 * even when the caller passes its own signal (which used to replace the timeout).
 */
import { createOllamaProvider } from './ollama';
import { createOpenRouterProvider } from './openrouter';

const TIMEOUT_MS = 5_000;

function hangUntilAborted() {
  return jest.spyOn(global, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })
  );
}

describe('AI stream time-to-first-byte timeout', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('Ollama: aborts a silent stream despite a caller signal', async () => {
    hangUntilAborted();
    const provider = createOllamaProvider({
      baseUrl: 'http://localhost:11434',
      timeout: TIMEOUT_MS,
    });
    const caller = new AbortController();

    const run = (async () => {
      for await (const chunk of provider.completeStream!(
        { model: 'm', messages: [{ role: 'user', content: 'hi' }] },
        caller.signal
      )) {
        void chunk;
      }
    })();
    const outcome = expect(run).rejects.toThrow(/timeout/i);
    await jest.advanceTimersByTimeAsync(TIMEOUT_MS + 1);
    await outcome;
    expect(caller.signal.aborted).toBe(false);
  });

  it('OpenRouter: yields an error chunk for a silent stream despite a caller signal', async () => {
    hangUntilAborted();
    const provider = createOpenRouterProvider({ apiKey: 'test-key', timeout: TIMEOUT_MS });
    const caller = new AbortController();
    const chunks: { finishReason?: string; error?: string; done?: boolean }[] = [];

    const run = (async () => {
      for await (const chunk of provider.completeStream!(
        { model: 'm', messages: [{ role: 'user', content: 'hi' }] },
        caller.signal
      )) {
        chunks.push(chunk);
      }
    })();
    await jest.advanceTimersByTimeAsync(TIMEOUT_MS + 1);
    await run;

    expect(chunks.at(-1)).toMatchObject({ finishReason: 'error', done: true });
    expect(chunks.at(-1)?.error).toMatch(/timeout/i);
  });
});

describe('AI stream with headers received but a silent body', () => {
  const request = { model: 'm', messages: [{ role: 'user' as const, content: 'hi' }] };

  beforeEach(() => {
    jest
      .spyOn(global, 'fetch')
      .mockImplementation(async () => new Response(new ReadableStream({ start: () => undefined })));
  });
  afterEach(() => jest.restoreAllMocks());

  it('Ollama: a caller abort ends the stream', async () => {
    const provider = createOllamaProvider({ baseUrl: 'http://localhost:11434', timeout: 60_000 });
    const caller = new AbortController();
    const run = (async () => {
      for await (const chunk of provider.completeStream!(request, caller.signal)) void chunk;
    })();
    const outcome = expect(run).rejects.toBeDefined();
    setTimeout(() => caller.abort(new Error('user cancelled')), 20);
    await outcome;
  });

  it('OpenRouter: a caller abort yields a cancelled chunk', async () => {
    const provider = createOpenRouterProvider({ apiKey: 'test-key', timeout: 60_000 });
    const caller = new AbortController();
    const chunks: { finishReason?: string; done?: boolean }[] = [];
    const run = (async () => {
      for await (const chunk of provider.completeStream!(request, caller.signal)) {
        chunks.push(chunk);
      }
    })();
    setTimeout(() => caller.abort(), 20);
    await run;
    expect(chunks.at(-1)).toMatchObject({ finishReason: 'cancelled', done: true });
  });

  it('OpenRouter: without a caller signal the provider timeout ends the stream', async () => {
    const provider = createOpenRouterProvider({ apiKey: 'test-key', timeout: 50 });
    const chunks: { finishReason?: string; done?: boolean }[] = [];
    for await (const chunk of provider.completeStream!(request)) chunks.push(chunk);
    expect(chunks.at(-1)).toMatchObject({ finishReason: 'error', done: true });
  });
});

/**
 * @jest-environment node
 *
 * Unit tests for the OpenRouter provider's SSE streaming path and class
 * wrapper. Only global fetch is faked.
 */
import { createOpenRouterProvider, OpenRouterProvider } from './openrouter';
import type { AIProvider } from '../types';

jest.mock('../retry', () => ({
  withRetry: jest.fn((fn: () => Promise<unknown>) => fn()),
  AI_PROVIDER_RETRY_CONFIG: {},
}));
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const request = {
  model: 'meta-llama/llama-3.3-70b-instruct:free',
  messages: [{ role: 'user' as const, content: 'hi' }],
};

function sse(chunks: string[]): Response {
  const enc = new TextEncoder();
  let i = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(c) {
        if (i < chunks.length) c.enqueue(enc.encode(chunks[i++]));
        else c.close();
      },
    })
  );
}
const data = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;

async function collect(gen: AsyncGenerator<unknown>) {
  const out: Record<string, unknown>[] = [];
  for await (const c of gen) out.push(c as Record<string, unknown>);
  return out;
}

describe('OpenRouter completeStream', () => {
  let fetchSpy: jest.SpyInstance;
  const make = (): AIProvider =>
    createOpenRouterProvider({ apiKey: 'k', baseUrl: 'http://or.test' });

  beforeEach(() => {
    fetchSpy = jest.spyOn(global, 'fetch');
  });
  afterEach(() => jest.restoreAllMocks());

  it('errors without an api key', async () => {
    const chunks = await collect(createOpenRouterProvider({ apiKey: '' }).completeStream!(request));
    expect(chunks).toEqual([
      { content: '', finishReason: 'error', error: 'API key is not configured', done: true },
    ]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('streams deltas, reasoning and usage until [DONE]', async () => {
    fetchSpy.mockResolvedValue(
      sse([
        ': keepalive\n\n',
        data({ choices: [{ delta: { content: 'Hel' } }] }),
        data({ choices: [{ delta: { reasoning_content: 'think' } }] }),
        data({ choices: [] }),
        'data: {bad json}\n\n',
        'event: x\n\n',
        data({
          choices: [{ delta: { content: 'lo' } }],
          usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
        }),
        'data: [DONE]\n\n',
      ])
    );
    const chunks = await collect(make().completeStream!(request));
    expect(chunks.filter((c) => c.content).map((c) => c.content)).toEqual(['Hel', 'lo']);
    expect(chunks[1]).toMatchObject({ reasoning: 'think', done: false });
    expect(chunks[chunks.length - 1]).toMatchObject({
      done: true,
      finishReason: 'stop',
      reasoning: 'think',
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
    });
  });

  it('ends on a finish_reason chunk', async () => {
    fetchSpy.mockResolvedValue(
      sse([
        data({ choices: [{ delta: { content: 'a' }, finish_reason: 'length' }] }),
        data({ choices: [{ delta: { content: 'never' } }] }),
      ])
    );
    const chunks = await collect(make().completeStream!(request));
    expect(chunks).toEqual([
      expect.objectContaining({ content: 'a', finishReason: 'length', done: true }),
    ]);
  });

  it('reports a non-OK response with the API message', async () => {
    fetchSpy.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'bad key' } }), {
        status: 401,
        statusText: 'Unauthorized',
      })
    );
    const chunks = await collect(make().completeStream!(request));
    expect(chunks[0]).toMatchObject({
      finishReason: 'error',
      error: 'HTTP 401 bad key',
      done: true,
    });
  });

  it('falls back to statusText when the error body is not JSON', async () => {
    fetchSpy.mockResolvedValue(new Response('<html>', { status: 502, statusText: 'Bad Gateway' }));
    const chunks = await collect(make().completeStream!(request));
    expect(chunks[0]).toMatchObject({ error: 'HTTP 502 Bad Gateway' });
  });

  it('reports a missing response body', async () => {
    fetchSpy.mockResolvedValue({ ok: true, status: 200, statusText: 'OK', body: null });
    const chunks = await collect(make().completeStream!(request));
    expect(chunks[0]).toMatchObject({ error: 'no response body', done: true });
  });

  it('reports a network failure as an error chunk', async () => {
    fetchSpy.mockRejectedValue(new Error('socket hang up'));
    const chunks = await collect(make().completeStream!(request));
    expect(chunks[0]).toMatchObject({ finishReason: 'error', error: 'socket hang up' });
  });

  it('uses a generic message for non-Error failures', async () => {
    fetchSpy.mockRejectedValue('nope');
    const chunks = await collect(make().completeStream!(request));
    expect(chunks[0]).toMatchObject({ error: 'streaming request failed' });
  });

  it('yields a cancelled chunk when the caller aborts', async () => {
    const controller = new AbortController();
    const enc = new TextEncoder();
    fetchSpy.mockResolvedValue(
      new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(enc.encode(data({ choices: [{ delta: { content: 'a' } }] })));
          },
        })
      )
    );
    const gen = make().completeStream!(request, controller.signal);
    expect((await gen.next()).value).toMatchObject({ content: 'a' });
    controller.abort();
    const next = await gen.next();
    expect(next.value).toEqual({ content: '', finishReason: 'cancelled', done: true });
  });
});

describe('OpenRouterProvider class (streaming)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('delegates completeStream and complete', async () => {
    const provider = new OpenRouterProvider({ apiKey: 'k', baseUrl: 'http://or.test' });
    const fetchSpy = jest.spyOn(global, 'fetch');
    fetchSpy.mockResolvedValueOnce(sse(['data: [DONE]\n\n']));
    const chunks = await collect(provider.completeStream(request));
    expect(chunks[0]).toMatchObject({ done: true, finishReason: 'stop' });

    fetchSpy.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'x' } }] }));
    expect(await provider.complete(request)).toMatchObject({ content: 'x' });
  });

  it('throws when the wrapped provider cannot stream', () => {
    const provider = new OpenRouterProvider();
    (provider as unknown as { provider: Partial<AIProvider> }).provider = {};
    expect(() => provider.completeStream(request)).toThrow('Streaming not supported');
  });
});

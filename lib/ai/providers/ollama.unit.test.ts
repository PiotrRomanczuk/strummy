/**
 * @jest-environment node
 *
 * Unit tests for the Ollama provider: model listing, completion, availability,
 * stream error paths and the legacy class wrapper. Only global fetch is faked.
 */
import { createOllamaProvider, OllamaProvider } from './ollama';

jest.mock('../retry', () => ({
  withRetry: jest.fn((fn: () => Promise<unknown>) => fn()),
  AI_PROVIDER_RETRY_CONFIG: {},
}));
jest.mock('@/lib/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

const request = { model: 'llama3.2', messages: [{ role: 'user' as const, content: 'hi' }] };
const baseUrl = 'http://ollama.test';

function bodyOf(chunks: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  let i = 0;
  return new ReadableStream({
    pull(c) {
      if (i < chunks.length) c.enqueue(enc.encode(chunks[i++]));
      else c.close();
    },
  });
}

async function collect(gen: AsyncGenerator<unknown>) {
  const out: Record<string, unknown>[] = [];
  for await (const c of gen) out.push(c as Record<string, unknown>);
  return out;
}

describe('Ollama provider', () => {
  let fetchSpy: jest.SpyInstance;
  beforeEach(() => {
    fetchSpy = jest.spyOn(global, 'fetch');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.OLLAMA_BASE_URL;
    delete process.env.AI_REQUEST_TIMEOUT;
  });

  describe('config', () => {
    it('reads base url and timeout from env', () => {
      process.env.OLLAMA_BASE_URL = 'http://env.test:1';
      process.env.AI_REQUEST_TIMEOUT = '1234';
      const cfg = createOllamaProvider().getConfig();
      expect(cfg).toMatchObject({ baseUrl: 'http://env.test:1', timeout: 1234, maxRetries: 2 });
    });

    it('falls back to defaults and lets overrides win', () => {
      expect(createOllamaProvider().getConfig()).toMatchObject({
        baseUrl: 'http://localhost:11434',
        timeout: 60000,
      });
      expect(createOllamaProvider({ baseUrl }).getConfig().baseUrl).toBe(baseUrl);
    });
  });

  describe('listModels', () => {
    it('maps ollama tags to model info', async () => {
      fetchSpy.mockResolvedValue(Response.json({ models: [{ name: 'qwen:7b' }] }));
      const models = await createOllamaProvider({ baseUrl }).listModels();
      expect(models).toEqual([
        expect.objectContaining({ id: 'qwen:7b', isLocal: true, isFree: true }),
      ]);
    });

    it('handles a response without models', async () => {
      fetchSpy.mockResolvedValue(Response.json({}));
      expect(await createOllamaProvider({ baseUrl }).listModels()).toEqual([]);
    });

    it('returns fallback models on non-OK response', async () => {
      fetchSpy.mockResolvedValue(new Response('x', { status: 500 }));
      const models = await createOllamaProvider({ baseUrl }).listModels();
      expect(models.map((m) => m.id)).toContain('llama3.2');
    });

    it('returns fallback models when fetch throws', async () => {
      fetchSpy.mockRejectedValue(new Error('down'));
      const models = await createOllamaProvider({ baseUrl }).listModels();
      expect(models.length).toBeGreaterThan(1);
    });
  });

  describe('complete', () => {
    it('returns content and usage', async () => {
      fetchSpy.mockResolvedValue(
        Response.json({
          message: { content: 'yo' },
          done: true,
          prompt_eval_count: 3,
          eval_count: 4,
        })
      );
      const result = await createOllamaProvider({ baseUrl }).complete(request);
      expect(result).toEqual({
        content: 'yo',
        finishReason: 'stop',
        usage: { promptTokens: 3, completionTokens: 4, totalTokens: 7 },
      });
      const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
      expect(body).toMatchObject({ stream: false, think: false });
      expect(body.options.temperature).toBe(0.7);
    });

    it('defaults missing fields', async () => {
      fetchSpy.mockResolvedValue(Response.json({}));
      const result = await createOllamaProvider({ baseUrl }).complete(request);
      expect(result).toEqual({
        content: '',
        finishReason: 'length',
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      });
    });

    it('turns a non-OK response into a provider error', async () => {
      fetchSpy.mockResolvedValue(new Response('boom', { status: 500, statusText: 'Server Error' }));
      const result = await createOllamaProvider({ baseUrl }).complete(request);
      expect(result).toMatchObject({ code: 'PROVIDER_ERROR' });
      expect((result as { error: string }).error).toContain('Server Error');
    });

    it('survives an unreadable error body', async () => {
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        text: () => Promise.reject(new Error('gone')),
      });
      const result = await createOllamaProvider({ baseUrl }).complete(request);
      expect(result).toMatchObject({ code: 'PROVIDER_ERROR' });
    });

    it('maps AbortError to TIMEOUT', async () => {
      const err = new Error('aborted');
      err.name = 'AbortError';
      fetchSpy.mockRejectedValue(err);
      expect(await createOllamaProvider({ baseUrl }).complete(request)).toMatchObject({
        code: 'TIMEOUT',
      });
    });

    it('maps connection failures to PROVIDER_ERROR', async () => {
      fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'));
      const result = await createOllamaProvider({ baseUrl }).complete(request);
      expect(result).toMatchObject({ code: 'PROVIDER_ERROR' });
      expect((result as { error: string }).error).toContain('ECONNREFUSED');
    });

    it('handles a non-Error rejection', async () => {
      fetchSpy.mockRejectedValue('weird');
      const result = await createOllamaProvider({ baseUrl }).complete(request);
      expect((result as { error: string }).error).toContain('Make sure Ollama is running');
    });
  });

  describe('isAvailable', () => {
    it('is true on an OK response', async () => {
      fetchSpy.mockResolvedValue(new Response('{}', { status: 200 }));
      expect(await createOllamaProvider({ baseUrl }).isAvailable()).toBe(true);
    });

    it('is false on non-OK or error', async () => {
      fetchSpy.mockResolvedValueOnce(new Response('', { status: 503 }));
      expect(await createOllamaProvider({ baseUrl }).isAvailable()).toBe(false);
      fetchSpy.mockRejectedValueOnce(new Error('down'));
      expect(await createOllamaProvider({ baseUrl }).isAvailable()).toBe(false);
    });
  });

  describe('completeStream', () => {
    it('reports an HTTP error as a final error chunk', async () => {
      fetchSpy.mockResolvedValue(new Response('model missing', { status: 404 }));
      const chunks = await collect(createOllamaProvider({ baseUrl }).completeStream!(request));
      expect(chunks).toEqual([
        expect.objectContaining({
          content: '',
          done: true,
          finishReason: 'error',
          error: 'HTTP 404 model missing',
        }),
      ]);
    });

    it('falls back to statusText when the error body cannot be read', async () => {
      fetchSpy.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Oops',
        body: null,
        text: () => Promise.reject(new Error('x')),
      });
      const chunks = await collect(createOllamaProvider({ baseUrl }).completeStream!(request));
      expect(chunks[0]).toMatchObject({ error: 'HTTP 500 Oops' });
    });

    it('yields one delta per line and ends with the done chunk', async () => {
      fetchSpy.mockResolvedValue(
        new Response(
          bodyOf([
            '{"message":{"content":"Hello"},"done":false}\n',
            '{"message":{"content":" world"},"done":false}\n',
            '{"message":{"content":""},"done":true}\n',
          ])
        )
      );
      const chunks = await collect(createOllamaProvider({ baseUrl }).completeStream!(request));
      expect(chunks.map((c) => c.content)).toEqual(['Hello', ' world', '']);
      expect(chunks.map((c) => Boolean(c.done))).toEqual([false, false, true]);
    });

    it('skips blank and non-JSON lines and handles split chunks', async () => {
      fetchSpy.mockResolvedValue(
        new Response(
          bodyOf(['\nnot json\n{"message":{"conten', 't":"Hi"}}\n', '{"message":{"content":"!"}}'])
        )
      );
      const chunks = await collect(createOllamaProvider({ baseUrl }).completeStream!(request));
      expect(chunks.filter((c) => c.content).map((c) => c.content)).toEqual(['Hi', '!']);
      expect(chunks[chunks.length - 1]).toEqual({ content: '', done: true });
    });

    it('stops at the first done line', async () => {
      fetchSpy.mockResolvedValue(
        new Response(bodyOf(['{"done":true}\n{"message":{"content":"late"}}\n']))
      );
      const chunks = await collect(createOllamaProvider({ baseUrl }).completeStream!(request));
      expect(chunks).toEqual([{ content: '', done: true }]);
    });

    it('throws when the caller aborts mid-stream', async () => {
      const controller = new AbortController();
      const enc = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(enc.encode('{"message":{"content":"a"}}\n'));
        },
      });
      fetchSpy.mockResolvedValue(new Response(body));
      const gen = createOllamaProvider({ baseUrl }).completeStream!(request, controller.signal);
      const first = await gen.next();
      expect(first.value).toMatchObject({ content: 'a' });
      controller.abort(new Error('cancelled'));
      await expect(gen.next()).rejects.toThrow('cancelled');
    });
  });

  describe('OllamaProvider class', () => {
    it('delegates every method', async () => {
      const provider = new OllamaProvider({ baseUrl });
      expect(provider.name).toBe('Ollama');
      expect(provider.getConfig().baseUrl).toBe(baseUrl);

      fetchSpy.mockResolvedValueOnce(Response.json({ models: [] }));
      expect(await provider.listModels()).toEqual([]);

      fetchSpy.mockResolvedValueOnce(Response.json({ message: { content: 'ok' }, done: true }));
      expect(await provider.complete(request)).toMatchObject({ content: 'ok' });

      fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 200 }));
      expect(await provider.isAvailable()).toBe(true);

      fetchSpy.mockResolvedValueOnce(new Response(bodyOf(['{"done":true}\n'])));
      expect(await collect(provider.completeStream(request))).toEqual([
        { content: '', done: true },
      ]);
    });
  });
});

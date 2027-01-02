/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * OpenRouter Provider Tests
 *
 * Tests for the OpenRouter AI provider implementation.
 */

import { createOpenRouterProvider } from './openrouter';
import { withRetry } from '../retry';
import type { AICompletionRequest } from '../types';

// Mock the retry module
jest.mock('../retry', () => ({
  withRetry: jest.fn((fn) => fn()),
  AI_PROVIDER_RETRY_CONFIG: {
    maxRetries: 3,
    initialDelayMs: 1000,
    maxDelayMs: 10000,
    backoffMultiplier: 2,
    retryableErrors: ['rate limit', '429', '500', '502', '503', '504'],
  },
}));

// Mock fetch globally
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('OpenRouter Provider', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    process.env = {
      ...originalEnv,
      OPENROUTER_API_KEY: 'test-api-key',
      NEXT_PUBLIC_API_BASE_URL: 'https://strummy.test',
    };
  });

  afterEach(() => {
    jest.useRealTimers();
    process.env = originalEnv;
  });

  describe('createOpenRouterProvider', () => {
    it('should use default configuration', () => {
      const provider = createOpenRouterProvider();
      const config = provider.getConfig();

      expect(config.baseUrl).toBe('https://openrouter.ai/api/v1');
      expect(config.apiKey).toBe('test-api-key');
      expect(config.timeout).toBe(60000);
      expect(config.maxRetries).toBe(3);
    });

    it('should merge custom configuration', () => {
      const provider = createOpenRouterProvider({
        timeout: 5000,
        maxRetries: 5,
      });
      const config = provider.getConfig();

      expect(config.timeout).toBe(5000);
      expect(config.maxRetries).toBe(5);
      expect(config.baseUrl).toBe('https://openrouter.ai/api/v1');
    });

    it('should include HTTP-Referer header from environment', () => {
      const provider = createOpenRouterProvider();
      const config = provider.getConfig();

      expect(config.headers).toBeDefined();
      expect(config.headers?.['HTTP-Referer']).toBe('https://strummy.test');
      expect(config.headers?.['X-Title']).toBe('Guitar CRM');
    });

    it('should use default referer when env not set', () => {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
      const provider = createOpenRouterProvider();
      const config = provider.getConfig();

      expect(config.headers?.['HTTP-Referer']).toBe('http://localhost:3000');
    });
  });

  describe('listModels', () => {
    it('offers only free models', async () => {
      const models = await createOpenRouterProvider().listModels();

      expect(models.length).toBeGreaterThan(0);
      expect(models.filter((model) => !model.isFree || !model.id.endsWith(':free'))).toEqual([]);
    });
  });

  describe('isAvailable', () => {
    it('should return true when API key is configured', async () => {
      const provider = createOpenRouterProvider();
      const available = await provider.isAvailable();

      expect(available).toBe(true);
    });

    it('should return false when API key is not configured', async () => {
      delete process.env.OPENROUTER_API_KEY;
      const provider = createOpenRouterProvider({ apiKey: undefined });
      const available = await provider.isAvailable();

      expect(available).toBe(false);
    });

    it('should return true when API key is passed in config', async () => {
      delete process.env.OPENROUTER_API_KEY;
      const provider = createOpenRouterProvider({ apiKey: 'custom-key' });
      const available = await provider.isAvailable();

      expect(available).toBe(true);
    });
  });

  describe('complete', () => {
    const mockRequest: AICompletionRequest = {
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      messages: [
        { role: 'system', content: 'You are a helpful assistant.' },
        { role: 'user', content: 'Hello!' },
      ],
      temperature: 0.7,
      maxTokens: 500,
    };

    it('should return error when API key is not configured', async () => {
      delete process.env.OPENROUTER_API_KEY;
      const provider = createOpenRouterProvider({ apiKey: undefined });

      const result = await provider.complete(mockRequest);

      expect('error' in result).toBe(true);
      expect((result as any).error).toContain('API key is not configured');
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should make correct API request', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [{ message: { content: 'Hello there!' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
          }),
      });

      const provider = createOpenRouterProvider();
      await provider.complete(mockRequest);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://openrouter.ai/api/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer test-api-key',
            'Content-Type': 'application/json',
          }),
        })
      );
    });

    it('should send correct request body', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [{ message: { content: 'Response' }, finish_reason: 'stop' }],
          }),
      });

      const provider = createOpenRouterProvider();
      await provider.complete(mockRequest);

      const callArgs = mockFetch.mock.calls[0];
      const body = JSON.parse(callArgs[1].body);

      // The request carries `…:free`, but OpenRouter retired those endpoints —
      // the provider normalises the suffix away before dispatch.
      expect(body.model).toBe('meta-llama/llama-3.3-70b-instruct');
      expect(body.messages).toEqual(mockRequest.messages);
      expect(body.temperature).toBe(0.7);
      expect(body.max_tokens).toBe(500);
      expect(body.stream).toBe(false);
    });

    it('should return successful completion response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [
              { message: { content: 'Hello! How can I help you?' }, finish_reason: 'stop' },
            ],
            usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 },
          }),
      });

      const provider = createOpenRouterProvider();
      const result = await provider.complete(mockRequest);

      expect('content' in result).toBe(true);
      expect((result as any).content).toBe('Hello! How can I help you?');
      expect((result as any).finishReason).toBe('stop');
      expect((result as any).usage).toEqual({
        promptTokens: 10,
        completionTokens: 8,
        totalTokens: 18,
      });
    });

    it('should handle response without usage data', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [{ message: { content: 'Response without usage' } }],
          }),
      });

      const provider = createOpenRouterProvider();
      const result = await provider.complete(mockRequest);

      expect('content' in result).toBe(true);
      expect((result as any).content).toBe('Response without usage');
      expect((result as any).usage).toBeUndefined();
    });

    it('should handle empty choices', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [],
          }),
      });

      const provider = createOpenRouterProvider();
      const result = await provider.complete(mockRequest);

      expect('content' in result).toBe(true);
      expect((result as any).content).toBe('');
    });

    it('should handle API error response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ error: 'Invalid API key' }),
      });

      const provider = createOpenRouterProvider();
      const result = await provider.complete(mockRequest);

      expect('error' in result).toBe(true);
      expect((result as any).error).toContain('Failed to connect to OpenRouter');
    });

    it('reports a rate limit as a provider error naming the status text', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        json: () => Promise.resolve({ error: 'Rate limit exceeded' }),
      });

      const result = await createOpenRouterProvider().complete(mockRequest);

      expect(result).toEqual({
        error: 'Failed to connect to OpenRouter: OpenRouter API Error: Too Many Requests',
        code: 'PROVIDER_ERROR',
      });
    });

    // Runs the real retry helper: only the HTTP status tells it that this error is worth retrying.
    it('retries a request refused with status 429 and returns the later answer', async () => {
      jest.useFakeTimers();
      const retry = jest.requireActual('../retry');
      jest
        .mocked(withRetry)
        .mockImplementationOnce((fn) => retry.withRetry(fn, retry.AI_PROVIDER_RETRY_CONFIG));
      mockFetch
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          json: () => Promise.resolve({}),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ choices: [{ message: { content: 'Second try' } }] }),
        });

      const pending = createOpenRouterProvider().complete(mockRequest);
      await jest.advanceTimersByTimeAsync(60_000);

      await expect(pending).resolves.toMatchObject({ content: 'Second try' });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should handle network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const provider = createOpenRouterProvider();
      const result = await provider.complete(mockRequest);

      expect('error' in result).toBe(true);
      expect((result as any).error).toContain('Failed to connect to OpenRouter');
    });

    it('should handle JSON parse error in error response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.reject(new Error('Invalid JSON')),
      });

      const provider = createOpenRouterProvider();
      const result = await provider.complete(mockRequest);

      expect(result).toMatchObject({ code: 'PROVIDER_ERROR' });
      expect((result as any).error).toContain('Internal Server Error');
    });

    it('should handle explicit stream: true', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            choices: [{ message: { content: 'Response' } }],
          }),
      });

      const provider = createOpenRouterProvider();
      await provider.complete({
        ...mockRequest,
        stream: true,
      });

      const body = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(body.stream).toBe(true);
    });
  });

  describe('getConfig', () => {
    it('should not expose mutable internal state', () => {
      const provider = createOpenRouterProvider();
      const config = provider.getConfig();

      // Mutating the returned config
      config.apiKey = 'mutated-key';

      // Should not affect internal state
      const freshConfig = provider.getConfig();
      expect(freshConfig.apiKey).toBe('test-api-key');
    });
  });
});

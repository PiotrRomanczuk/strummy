/**
 * AI Provider Factory Tests
 *
 * Tests for the provider factory that manages AI provider selection and caching.
 */

import { AIProviderFactory, createProviderFactory } from './provider-factory';
import type { AIProvider, AIProviderConfig, AIModelInfo, AIResult } from './types';

// Mock the provider modules
jest.mock('./providers/openrouter', () => ({
  createOpenRouterProvider: jest.fn(),
}));

jest.mock('./providers/ollama', () => ({
  createOllamaProvider: jest.fn(),
}));

jest.mock('./providers/openai', () => ({
  createOpenAIProvider: jest.fn(),
}));

import { createOpenRouterProvider } from './providers/openrouter';
import { createOllamaProvider } from './providers/ollama';
import { createOpenAIProvider } from './providers/openai';

const mockCreateOpenRouterProvider = createOpenRouterProvider as jest.MockedFunction<
  typeof createOpenRouterProvider
>;
const mockCreateOllamaProvider = createOllamaProvider as jest.MockedFunction<
  typeof createOllamaProvider
>;
const mockCreateOpenAIProvider = createOpenAIProvider as jest.MockedFunction<
  typeof createOpenAIProvider
>;

// Helper to create mock provider
const createMockProvider = (name: string, isAvailable: boolean = true): AIProvider => ({
  name,
  listModels: jest.fn().mockResolvedValue([
    {
      id: `${name}-model-1`,
      name: `${name} Model 1`,
      provider: name,
      description: 'Test model',
      bestFor: ['testing'],
      contextWindow: 4096,
      isFree: true,
    },
  ] as AIModelInfo[]),
  complete: jest.fn().mockResolvedValue({
    content: `Response from ${name}`,
    finishReason: 'stop',
    usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
  } as AIResult),
  isAvailable: jest.fn().mockResolvedValue(isAvailable),
  getConfig: jest.fn().mockReturnValue({
    baseUrl: `https://${name}.example.com`,
    timeout: 30000,
  } as AIProviderConfig),
});

describe('AI Provider Factory', () => {
  let mockOllamaProvider: AIProvider;
  let mockOpenRouterProvider: AIProvider;
  let mockOpenAIProvider: AIProvider;

  beforeEach(() => {
    jest.clearAllMocks();

    // Reset environment variables
    delete process.env.AI_PROVIDER;

    // Create fresh mock providers
    mockOllamaProvider = createMockProvider('Ollama', true);
    mockOpenRouterProvider = createMockProvider('OpenRouter', true);
    mockOpenAIProvider = createMockProvider('OpenAI', true);

    mockCreateOllamaProvider.mockReturnValue(mockOllamaProvider);
    mockCreateOpenRouterProvider.mockReturnValue(mockOpenRouterProvider);
    mockCreateOpenAIProvider.mockReturnValue(mockOpenAIProvider);
  });

  describe('AI_PROVIDER', () => {
    // The variable is read when the module loads, so each case loads a fresh copy.
    const providerNameFor = async (value: string | undefined) => {
      if (value === undefined) delete process.env.AI_PROVIDER;
      else process.env.AI_PROVIDER = value;

      let name = '';
      await jest.isolateModulesAsync(async () => {
        const openrouter = await import('./providers/openrouter');
        const ollama = await import('./providers/ollama');
        const openai = await import('./providers/openai');
        jest.mocked(openrouter.createOpenRouterProvider).mockReturnValue(mockOpenRouterProvider);
        jest.mocked(ollama.createOllamaProvider).mockReturnValue(mockOllamaProvider);
        jest.mocked(openai.createOpenAIProvider).mockReturnValue(mockOpenAIProvider);

        const factory = await import('./provider-factory');
        name = (await factory.getAIProvider()).name;
      });
      return name;
    };

    it.each([
      ['openrouter', 'OpenRouter'],
      ['OLLAMA', 'Ollama'],
      ['openai', 'OpenAI'],
      ['mock', 'Mock'],
      ['not-a-provider', 'Auto'],
      [undefined, 'Auto'],
    ])('set to %s selects the %s provider', async (value, name) => {
      await expect(providerNameFor(value)).resolves.toBe(name);
    });
  });

  describe('getProvider', () => {
    it('should cache provider and return same instance', async () => {
      const factory = createProviderFactory();
      factory.updateConfig({ provider: 'openrouter' });

      const provider1 = await factory.getProvider();
      const provider2 = await factory.getProvider();

      expect(provider1).toBe(provider2);
      // Should only create once due to caching
      expect(mockCreateOpenRouterProvider).toHaveBeenCalledTimes(1);
    });

    it('should clear cache and get new provider after clearCache', async () => {
      const factory = createProviderFactory();
      factory.updateConfig({ provider: 'openrouter' });

      await factory.getProvider();
      factory.clearCache();
      await factory.getProvider();

      // Should create twice after cache clear
      expect(mockCreateOpenRouterProvider).toHaveBeenCalledTimes(2);
    });

    it('should clear cache when config is updated', async () => {
      const factory = createProviderFactory();
      factory.updateConfig({ provider: 'openrouter' });

      await factory.getProvider();
      factory.updateConfig({ provider: 'ollama' });
      const provider = await factory.getProvider();

      expect(factory.getConfig().provider).toBe('ollama');
      expect(provider.name).toBe('Ollama');
    });
  });

  describe('getAvailableProviders', () => {
    it('should return list of all providers with availability status', async () => {
      const factory = createProviderFactory();

      const providers = await factory.getAvailableProviders();

      expect(providers).toEqual([
        { name: 'OpenRouter (Cloud)', available: true },
        { name: 'Ollama (Local)', available: true },
        { name: 'OpenAI (Cloud)', available: true },
      ]);
    });

    it('should correctly report unavailable providers', async () => {
      mockOllamaProvider = createMockProvider('Ollama', false);
      mockOpenRouterProvider = createMockProvider('OpenRouter', false);
      mockOpenAIProvider = createMockProvider('OpenAI', false);
      mockCreateOllamaProvider.mockReturnValue(mockOllamaProvider);
      mockCreateOpenRouterProvider.mockReturnValue(mockOpenRouterProvider);
      mockCreateOpenAIProvider.mockReturnValue(mockOpenAIProvider);

      const factory = createProviderFactory();
      const providers = await factory.getAvailableProviders();

      expect(providers).toEqual([
        { name: 'OpenRouter (Cloud)', available: false },
        { name: 'Ollama (Local)', available: false },
        { name: 'OpenAI (Cloud)', available: false },
      ]);
    });
  });

  describe('auto fallback chain', () => {
    const request = { model: 'meta-llama/llama-3.2-3b-instruct:free', messages: [] };

    it('tries OpenRouter, then Ollama, then OpenAI', async () => {
      (mockOpenRouterProvider.complete as jest.Mock).mockResolvedValue({ error: '402' });
      (mockOllamaProvider.complete as jest.Mock).mockResolvedValue({ error: 'down' });

      const factory = createProviderFactory();
      factory.updateConfig({ provider: 'auto' });
      const result = await (await factory.getProvider()).complete(request);

      expect(result).toMatchObject({ content: 'Response from OpenAI' });
      const order = [mockOpenRouterProvider, mockOllamaProvider, mockOpenAIProvider].map(
        (p) => (p.complete as jest.Mock).mock.invocationCallOrder[0]
      );
      expect(order).toEqual([...order].sort((x, y) => x - y));
    });

    it('sends Ollama its mapped local model, not the OpenRouter id', async () => {
      (mockOpenRouterProvider.complete as jest.Mock).mockResolvedValue({ error: '402' });

      const factory = createProviderFactory();
      factory.updateConfig({ provider: 'auto' });
      await (await factory.getProvider()).complete(request);

      const sent = (mockOllamaProvider.complete as jest.Mock).mock.calls[0][0];
      expect(sent.model).not.toBe(request.model);
    });
  });
});

describe('AIProviderFactory class', () => {
  it('getInstance always returns the same instance', () => {
    expect(AIProviderFactory.getInstance()).toBe(AIProviderFactory.getInstance());
  });
});

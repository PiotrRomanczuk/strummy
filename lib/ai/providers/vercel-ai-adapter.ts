/**
 * Vercel AI SDK Adapter
 *
 * Wraps the Vercel AI SDK (@ai-sdk/openai-compatible) to provide
 * the same AIProvider interface used by the rest of the codebase.
 * Replaces the custom fetch-based OpenRouter provider with a
 * battle-tested SDK for streaming, structured output, and tool calling.
 */

import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { streamText, generateText, generateObject, APICallError } from 'ai';

import { assertAiEnabled } from '@/lib/config/ai';
import type { z } from 'zod';
import type {
  AIProvider,
  AIProviderConfig,
  AICompletionRequest,
  AIResult,
  AIModelInfo,
  AIStreamChunk,
} from '../types';
import { FREE_OPENROUTER_MODELS } from '@/lib/ai-models';
import { resolveOpenRouterModel } from '@/lib/ai/model-mappings';
import { pinnedOpenAIModel } from './openai';
import { logger } from '@/lib/logger';

/**
 * Extract an actionable message from an AI SDK error. Plain "No output
 * generated" (thrown when a stream ends with zero text and no cause) hides
 * the real provider rejection — surface the HTTP status + response body for
 * APICallError instead, since that's almost always a key/billing/model-access
 * issue on the OpenRouter side.
 */
function describeStreamError(error: unknown): string {
  if (APICallError.isInstance(error)) {
    const status = error.statusCode ? ` (HTTP ${error.statusCode})` : '';
    const body = error.responseBody ? ` — ${error.responseBody.slice(0, 300)}` : '';
    return `${error.message}${status}${body}`;
  }
  if (error instanceof Error) return error.message;
  return 'Streaming error';
}

/**
 * Create the OpenRouter-compatible Vercel AI SDK provider
 */
function createVercelOpenRouterProvider() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }

  return createOpenAICompatible({
    name: 'openrouter',
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
    headers: {
      'HTTP-Referer': process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3000',
      'X-Title': 'Guitar CRM',
    },
  });
}

/**
 * AI SDK 7 rejects system messages inside `messages` ("Use the instructions
 * option instead"). The registry builds OpenAI-style lists with a leading
 * system message, so split them: system text → `instructions`, the rest stays.
 */
export function splitInstructions(messages: AICompletionRequest['messages']): {
  instructions: string | undefined;
  messages: { role: 'user' | 'assistant'; content: string }[];
} {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content);
  return {
    instructions: system.length ? system.join('\n\n') : undefined,
    messages: messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content })),
  };
}

// Cached provider instance
let cachedProvider: ReturnType<typeof createVercelOpenRouterProvider> | null = null;

function getVercelProvider() {
  if (!cachedProvider) {
    cachedProvider = createVercelOpenRouterProvider();
  }
  return cachedProvider;
}

/**
 * Create an AIProvider that uses the Vercel AI SDK under the hood
 */
export function createVercelAIProvider(): AIProvider {
  const config: AIProviderConfig = {
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY,
    timeout: parseInt(process.env.AI_REQUEST_TIMEOUT || '60000', 10),
  };

  return {
    name: 'OpenRouter (Vercel AI SDK)',

    async listModels(): Promise<AIModelInfo[]> {
      return FREE_OPENROUTER_MODELS;
    },

    async complete(request: AICompletionRequest): Promise<AIResult> {
      try {
        const provider = getVercelProvider();
        const model = provider.chatModel(resolveOpenRouterModel(request.model));

        const result = await generateText({
          model,
          ...splitInstructions(request.messages),
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens,
        });

        return {
          content: result.text,
          finishReason: result.finishReason,
          usage: result.usage
            ? {
                promptTokens: result.usage.inputTokens ?? 0,
                completionTokens: result.usage.outputTokens ?? 0,
                totalTokens: (result.usage.inputTokens ?? 0) + (result.usage.outputTokens ?? 0),
              }
            : undefined,
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        logger.error('[Vercel AI] complete error:', error);
        return { error: msg };
      }
    },

    async *completeStream(
      request: AICompletionRequest,
      signal?: AbortSignal
    ): AsyncGenerator<AIStreamChunk, void, undefined> {
      try {
        const provider = getVercelProvider();
        const model = provider.chatModel(resolveOpenRouterModel(request.model));

        const result = streamText({
          model,
          ...splitInstructions(request.messages),
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens,
          abortSignal: signal,
        });

        // Consume fullStream (not textStream) so provider-level failures surface
        // as their own 'error' part instead of silently producing zero text
        // chunks — which otherwise resolves to the SDK's generic, unhelpful
        // "No output generated. Check the stream for errors." once
        // finishReason/usage are awaited below.
        for await (const part of result.fullStream) {
          if (part.type === 'text-delta') {
            yield { content: part.text, done: false };
          } else if (part.type === 'error') {
            throw part.error instanceof Error
              ? part.error
              : new Error(describeStreamError(part.error));
          }
        }

        // Final chunk with usage stats
        const usage = await result.usage;
        yield {
          content: '',
          done: true,
          finishReason: (await result.finishReason) || 'stop',
          usage: usage
            ? {
                promptTokens: usage.inputTokens ?? 0,
                completionTokens: usage.outputTokens ?? 0,
                totalTokens: (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0),
              }
            : undefined,
        };
      } catch (error) {
        if (signal?.aborted) {
          yield { content: '', done: true, finishReason: 'cancelled' };
          return;
        }
        const msg = describeStreamError(error);
        logger.error('[Vercel AI] stream error:', error);
        yield { content: '', done: true, finishReason: 'error', error: msg };
      }
    },

    async isAvailable(): Promise<boolean> {
      return !!process.env.OPENROUTER_API_KEY;
    },

    getConfig(): AIProviderConfig {
      return config;
    },
  };
}

/**
 * The model structured output runs on. Follows AI_PROVIDER=openai (pinned
 * OpenAI model, same as the registry's OpenAI provider) so a deployment that
 * funds OpenAI does not send every structured call to an unfunded OpenRouter
 * account first; everything else goes to OpenRouter as before.
 */
export function structuredModel(requested: string) {
  assertAiEnabled();
  const openAIKey = process.env.OPENAI_API_KEY;
  if (process.env.AI_PROVIDER === 'openai' && openAIKey) {
    const openai = createOpenAICompatible({
      name: 'openai',
      baseURL: 'https://api.openai.com/v1',
      apiKey: openAIKey,
    });
    return openai.chatModel(pinnedOpenAIModel());
  }
  return getVercelProvider().chatModel(resolveOpenRouterModel(requested));
}

/**
 * Generate structured output using Vercel AI SDK's generateObject.
 * Returns typed data matching the provided Zod schema.
 */
export async function generateStructuredOutput<T>(params: {
  model: string;
  systemPrompt: string;
  userMessage: string;
  schema: z.ZodType<T>;
  schemaName?: string;
  temperature?: number;
  /** Without a cap the SDK asks for the model's maximum (32k), which small balances refuse. */
  maxOutputTokens?: number;
  /**
   * OpenRouter reasoning budget. Reasoning models spend the output budget on
   * thinking first; without a cap they can end with no answer at all
   * ("No object generated", nemotron-3.5 on production, 2026-10-21).
   */
  reasoningEffort?: 'low' | 'medium' | 'high';
}): Promise<{ data: T; usage?: { promptTokens: number; completionTokens: number } }> {
  const result = await generateObject({
    model: structuredModel(params.model),
    schema: params.schema,
    schemaName: params.schemaName,
    instructions: params.systemPrompt,
    messages: [{ role: 'user', content: params.userMessage }],
    temperature: params.temperature ?? 0.3,
    maxOutputTokens: params.maxOutputTokens ?? 4000,
    providerOptions: params.reasoningEffort
      ? { openrouter: { reasoning: { effort: params.reasoningEffort } } }
      : undefined,
  });

  return {
    data: result.object,
    usage: result.usage
      ? {
          promptTokens: result.usage.inputTokens ?? 0,
          completionTokens: result.usage.outputTokens ?? 0,
        }
      : undefined,
  };
}

/**
 * Clear the cached provider (useful for testing or config changes)
 */
export function clearVercelProviderCache(): void {
  cachedProvider = null;
}

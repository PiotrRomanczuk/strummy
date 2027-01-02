/**
 * @jest-environment node
 */
import { createOpenAIProvider, pinnedOpenAIModel } from './openai';

describe('openai provider', () => {
  const originalKey = process.env.OPENAI_API_KEY;

  afterEach(() => {
    delete process.env.OPENAI_DEFAULT_MODEL;
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
    jest.restoreAllMocks();
  });

  it('defaults to the cheapest chat model', () => {
    expect(pinnedOpenAIModel()).toBe('gpt-4o-mini');
  });

  it('sends OPENAI_DEFAULT_MODEL instead of whatever model the caller asked for', async () => {
    process.env.OPENAI_DEFAULT_MODEL = 'gpt-5-mini';
    process.env.OPENAI_API_KEY = 'test-key';
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(Response.json({ choices: [{ message: { content: 'ok' } }] }));

    await createOpenAIProvider().complete({ model: 'meta-llama/llama-3.3-70b', messages: [] });

    expect(pinnedOpenAIModel()).toBe('gpt-5-mini');
    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)).model).toBe('gpt-5-mini');
  });

  it('does the same for a streamed answer', async () => {
    process.env.OPENAI_DEFAULT_MODEL = 'gpt-5-mini';
    process.env.OPENAI_API_KEY = 'test-key';
    const fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(new Response('data: [DONE]\n\n'));

    const stream = createOpenAIProvider().completeStream!({
      model: 'meta-llama/llama-3.3-70b',
      messages: [],
    });
    for await (const chunk of stream) expect(chunk.error).toBeUndefined();

    expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)).model).toBe('gpt-5-mini');
  });

  it('points at api.openai.com and identifies as OpenAI', () => {
    const provider = createOpenAIProvider();
    expect(provider.name).toBe('OpenAI');
    expect(provider.getConfig().baseUrl).toBe('https://api.openai.com/v1');
  });

  it('lists only the pinned model', async () => {
    const models = await createOpenAIProvider().listModels();
    expect(models).toHaveLength(1);
    expect(models[0].id).toBe('gpt-4o-mini');
  });
});

import {
  buildSummaryUserMessage,
  POST_LESSON_SUMMARY_PROMPT,
  type SummaryPromptInput,
} from '@/lib/ai/agents/post-lesson-summary-prompt';

type ModelAnswer = { summary: string; error: string | null };

/** Asks the model for the message; a failure is an answer without a text, never a throw. */
export async function askSummaryModel(
  model: string,
  input: SummaryPromptInput
): Promise<ModelAnswer> {
  try {
    const { generateTextOutput } = await import('@/lib/ai/providers/text-output');
    const result = await generateTextOutput({
      model,
      systemPrompt: POST_LESSON_SUMMARY_PROMPT,
      userMessage: buildSummaryUserMessage(input),
      reasoningEffort: 'low',
    });
    const summary = result.text.trim();
    return {
      summary,
      error: summary ? null : `Empty answer (${result.finishReason ?? 'unknown'})`,
    };
  } catch (e) {
    return { summary: '', error: e instanceof Error ? e.message : String(e) };
  }
}

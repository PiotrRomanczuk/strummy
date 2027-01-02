'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle } from 'lucide-react';
import type { AIGeneration } from '@/types/ai-generation';
import { truncateContent } from './ai-generation.helpers';

/** Two lines of the result (or the failure), its author when loaded, and the model id in mono. */
export function AIGenerationSummary({ generation }: { generation: AIGeneration }) {
  const t = useTranslations('AI');
  const author =
    generation.author === null
      ? t('historyTableAuthorDemo')
      : generation.author?.full_name || generation.author?.email;

  return (
    <div className="min-w-0">
      {generation.is_successful ? (
        <p className="line-clamp-2 text-[13.5px] leading-relaxed text-[var(--ink)]">
          {truncateContent(generation.output_content, 160)}
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-[13.5px] text-[var(--danger)]">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span>{t('historyTableGenerationFailed')}</span>
        </p>
      )}
      {author && (
        <span className="mt-1 block text-[13px] text-[var(--ink-3)]">
          {t('historyTableAuthor', { name: author })}
        </span>
      )}
      <span className="mt-1 block font-mono text-[12px] text-[var(--ink-4)]">
        {generation.model_id ? generation.model_id.split('/').pop() : '-'}
      </span>
    </div>
  );
}

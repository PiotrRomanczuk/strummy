'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { PromptTemplateRow } from '@/app/actions/admin/prompts';
import { PromptCard } from './PromptsClient.Card';
import { groupByCategory } from './prompts.helpers';

type Props = {
  initialPrompts: PromptTemplateRow[];
};

export const PromptsClient = ({ initialPrompts }: Props) => {
  const t = useTranslations('AdminPrompts');
  const [prompts, setPrompts] = useState<PromptTemplateRow[]>(initialPrompts);
  const groups = useMemo(() => groupByCategory(prompts), [prompts]);

  const handleSaved = (id: string, promptTemplate: string) => {
    setPrompts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, prompt_template: promptTemplate } : p))
    );
  };

  if (prompts.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
        {t('empty')}
      </div>
    );
  }

  return (
    <div className="grid gap-8">
      {groups.map((group) => (
        <section key={group.category} aria-labelledby={`prompt-group-${group.category}`}>
          <h2
            id={`prompt-group-${group.category}`}
            className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground"
          >
            {t(`categories.${group.category}`)}
          </h2>
          <div className="grid gap-3">
            {group.items.map((prompt) => (
              <PromptCard key={prompt.id} prompt={prompt} onSaved={handleSaved} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};

'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { PromptTemplateRow } from '@/app/actions/admin/prompts';
import { Button } from '@/components/ui/button';
import { PromptAddDialog } from './PromptsClient.AddDialog';
import { PromptCard } from './PromptsClient.Card';
import { groupByCategory } from './prompts.helpers';

type Props = {
  initialPrompts: PromptTemplateRow[];
  /** Page title block, rendered on the left of the add button. */
  header: ReactNode;
};

export const PromptsClient = ({ initialPrompts, header }: Props) => {
  const t = useTranslations('AdminPrompts');
  const [prompts, setPrompts] = useState<PromptTemplateRow[]>(initialPrompts);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const groups = useMemo(() => groupByCategory(prompts), [prompts]);

  const handleSaved = (id: string, promptTemplate: string) => {
    setPrompts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, prompt_template: promptTemplate } : p))
    );
  };

  const handleCreated = (prompt: PromptTemplateRow) => setPrompts((prev) => [...prev, prompt]);

  return (
    <>
      <div className="mb-6 flex items-start justify-between gap-4">
        {header}
        <Button onClick={() => setIsAddOpen(true)} className="shrink-0">
          {t('add.button')}
        </Button>
      </div>
      {prompts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-12 text-center">
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
          <Button size="sm" className="mt-3" onClick={() => setIsAddOpen(true)}>
            {t('add.button')}
          </Button>
        </div>
      ) : (
        <PromptGroups groups={groups} onSaved={handleSaved} />
      )}
      <PromptAddDialog open={isAddOpen} onOpenChange={setIsAddOpen} onCreated={handleCreated} />
    </>
  );
};

function PromptGroups({
  groups,
  onSaved,
}: {
  groups: ReturnType<typeof groupByCategory>;
  onSaved: (id: string, promptTemplate: string) => void;
}) {
  const t = useTranslations('AdminPrompts');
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
              <PromptCard key={prompt.id} prompt={prompt} onSaved={onSaved} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

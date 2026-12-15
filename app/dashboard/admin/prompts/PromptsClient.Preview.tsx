'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { isLongTemplate } from './prompts.helpers';

export const PromptPreview = ({ text }: { text: string }) => {
  const t = useTranslations('AdminPrompts');
  const [isExpanded, setIsExpanded] = useState(false);
  const isLong = isLongTemplate(text);

  return (
    <div className="mt-3">
      <pre
        className={`overflow-x-auto whitespace-pre-wrap rounded-lg border border-border bg-muted p-3 font-mono text-[12.5px] text-foreground ${
          isLong && !isExpanded ? 'line-clamp-4' : ''
        }`}
      >
        {text}
      </pre>
      {isLong && (
        <Button
          variant="link"
          size="sm"
          className="mt-1 h-auto px-0"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((v) => !v)}
        >
          {isExpanded ? t('collapse') : t('showAll')}
        </Button>
      )}
    </div>
  );
};

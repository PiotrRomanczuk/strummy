import { useTranslations } from 'next-intl';
import type { PromptTemplateRow } from '@/app/actions/admin/prompts';
import { Badge } from '@/components/ui/badge';
import { variableNames } from './prompts.helpers';

export const PromptTitle = ({ prompt }: { prompt: PromptTemplateRow }) => {
  const t = useTranslations('AdminPrompts');
  const variables = variableNames(prompt.variables);

  return (
    <div className="min-w-0">
      <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
        {prompt.name}
        {prompt.is_system && <Badge variant="outline">{t('system')}</Badge>}
        {!prompt.is_active && (
          <Badge className="border-destructive bg-destructive/10 text-destructive">
            {t('inactive')}
          </Badge>
        )}
      </h3>
      {prompt.description && (
        <p className="mt-1 text-[13px] text-muted-foreground">{prompt.description}</p>
      )}
      {variables.length > 0 && (
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          {t('variables')}: <span className="font-mono">{variables.join(', ')}</span>
        </p>
      )}
    </div>
  );
};

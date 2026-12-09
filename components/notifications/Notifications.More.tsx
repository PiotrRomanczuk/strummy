import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

type Props = { isLoading: boolean; hasError: boolean; onLoad: () => void };

/** "Załaduj więcej" with a busy state, and the error line with its own retry. */
export const NotificationsMore = ({ isLoading, hasError, onLoad }: Props) => {
  const t = useTranslations('Notifications');
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-4">
      <Button
        type="button"
        variant="secondary"
        onClick={onLoad}
        disabled={isLoading}
        aria-busy={isLoading}
      >
        {isLoading && <Loader2 className="animate-spin" aria-hidden="true" />}
        {isLoading ? t('listLoadingMore') : t('listLoadMore')}
      </Button>
      {hasError && (
        <Alert variant="destructive" className="flex items-center gap-3">
          <span className="grow">{t('listLoadError')}</span>
          <button
            type="button"
            onClick={onLoad}
            className="shrink-0 border-0 bg-transparent p-0 text-sm text-gold-ink underline-offset-4 hover:underline"
          >
            {t('listRetry')}
          </button>
        </Alert>
      )}
    </div>
  );
};

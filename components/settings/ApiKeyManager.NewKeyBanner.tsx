'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { NewKeyResponse } from './api-key-manager.types';

interface Props {
  newKey: NewKeyResponse;
  onCopy: () => void;
  onClose: () => void;
}

/**
 * Shown once, right after a key is created: the only time the raw secret is
 * visible. The warning is ours (messages), not the API's English text.
 */
export function ApiKeyManagerNewKeyBanner({ newKey, onCopy, onClose }: Props) {
  const t = useTranslations('Settings');

  return (
    <Alert className="border-[var(--gold)] bg-[var(--gold-tint)]">
      <AlertTitle>{t('apiKeysCreatedHeading')}</AlertTitle>
      <AlertDescription className="text-[var(--ink-2)]">
        <p>{t('apiKeysOneTimeWarning')}</p>
        <div className="w-full">
          <p className="mb-1 text-xs text-[var(--ink-3)]">{t('apiKeysKeyLabel')}</p>
          <code className="block rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-3 py-2.5 font-[family-name:var(--mono)] text-[12.5px] font-medium break-all text-[var(--ink)]">
            {newKey.key}
          </code>
        </div>
        <div className="mt-1 flex gap-2">
          <Button type="button" size="sm" onClick={onCopy}>
            {t('apiKeysCopyButton')}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {t('apiKeysCloseButton')}
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

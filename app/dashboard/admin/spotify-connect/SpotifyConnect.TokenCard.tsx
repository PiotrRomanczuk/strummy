'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import FormAlert from '@/components/shared/FormAlert';

const ENV_VARIABLE = 'SPOTIFY_USER_REFRESH_TOKEN';

/**
 * One-time token card. The value stays masked in the DOM until "Pokaż" is
 * clicked; "Kopiuj" copies without revealing it.
 */
export function SpotifyConnectTokenCard({ token }: { token: string }) {
  const t = useTranslations('SpotifyConnect');
  const [isRevealed, setIsRevealed] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [hasCopyError, setHasCopyError] = useState(false);

  async function copy() {
    setHasCopyError(false);
    try {
      await navigator.clipboard.writeText(`${ENV_VARIABLE}=${token}`);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      setHasCopyError(true);
    }
  }

  return (
    <Card className="border-[var(--success)]" data-testid="spotify-token-card">
      <CardContent className="space-y-3 py-4">
        <p className="font-semibold text-[var(--success)]">{t('tokenTitle')}</p>
        <p className="text-muted-foreground text-sm">
          {t.rich('tokenIntro', {
            variable: () => <code className="font-mono text-xs">{ENV_VARIABLE}</code>,
          })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <output
            aria-label={t('tokenLabel')}
            className="bg-muted min-w-0 flex-1 overflow-x-auto rounded-md px-3 py-2 font-mono text-xs whitespace-nowrap"
          >
            {isRevealed ? token : '•'.repeat(20)}
          </output>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={isRevealed}
            onClick={() => setIsRevealed((value) => !value)}
          >
            {isRevealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            {isRevealed ? t('tokenHide') : t('tokenShow')}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {isCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {isCopied ? t('tokenCopied') : t('tokenCopy')}
          </Button>
        </div>
        {hasCopyError && <FormAlert type="error" message={t('tokenCopyFailed')} />}
        <p className="text-muted-foreground text-xs">{t('tokenOnce')}</p>
      </CardContent>
    </Card>
  );
}

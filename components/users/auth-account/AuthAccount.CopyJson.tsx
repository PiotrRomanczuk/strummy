'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

type CopyState = 'idle' | 'copied' | 'failed';

const LABEL = { idle: 'copyJson', copied: 'copied', failed: 'copyFailed' } as const;

export const CopyJsonButton = ({ json }: { json: string }) => {
  const t = useTranslations('AuthAccount');
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setState('copied');
    } catch {
      setState('failed');
    }
  };

  return (
    <Button type="button" variant="outline" onClick={copy}>
      <span aria-live="polite">{t(LABEL[state])}</span>
    </Button>
  );
};

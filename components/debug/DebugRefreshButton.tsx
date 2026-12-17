'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

interface DebugRefreshButtonProps {
  onRefresh: () => void;
  isLoading: boolean;
}

const AUTO_REFRESH_SECONDS = 30;

export function DebugRefreshButton({ onRefresh, isLoading }: DebugRefreshButtonProps) {
  const t = useTranslations('AdminDebug');
  const switchId = useId();
  const [isAuto, setIsAuto] = useState(false);
  const [countdown, setCountdown] = useState(AUTO_REFRESH_SECONDS);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!isAuto) return;
    const refreshTimer = setInterval(() => onRefreshRef.current(), AUTO_REFRESH_SECONDS * 1000);
    const tickTimer = setInterval(
      () => setCountdown((seconds) => (seconds <= 1 ? AUTO_REFRESH_SECONDS : seconds - 1)),
      1000
    );
    return () => {
      clearInterval(refreshTimer);
      clearInterval(tickTimer);
    };
  }, [isAuto]);

  const handleToggle = (next: boolean) => {
    setCountdown(AUTO_REFRESH_SECONDS);
    setIsAuto(next);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Label htmlFor={switchId} className="text-sm">
        <Switch id={switchId} checked={isAuto} onCheckedChange={handleToggle} />
        {t('autoRefresh')}
        {isAuto && (
          <span className="font-[family-name:var(--mono)] text-[var(--ink-3)]">
            {t('autoCountdown', { seconds: countdown })}
          </span>
        )}
      </Label>
      <Button
        variant="outline"
        size="sm"
        onClick={onRefresh}
        disabled={isLoading}
        className="gap-2"
      >
        <RefreshCw className={cn('size-3.5', isLoading && 'animate-spin')} aria-hidden="true" />
        {isLoading ? t('refreshing') : t('refresh')}
      </Button>
    </div>
  );
}

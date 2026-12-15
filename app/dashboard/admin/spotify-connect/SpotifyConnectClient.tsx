'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ExternalLink, Loader2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import FormAlert from '@/components/shared/FormAlert';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { consumeSpotifyRefreshToken } from './actions';
import { SpotifyConnectNowPlaying } from './SpotifyConnect.NowPlaying';
import { SpotifyConnectTokenCard } from './SpotifyConnect.TokenCard';
import { useSpotifyConnection } from './useSpotifyConnection';

const ERROR_MESSAGE = { network: 'networkError', server: 'serverError' } as const;

export function SpotifyConnectClient() {
  const t = useTranslations('SpotifyConnect');
  const searchParams = useSearchParams();
  const isAuthorised = Boolean(searchParams.get('success'));
  const hasOAuthError = Boolean(searchParams.get('error'));
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const { status, track, isTesting, error, check } = useSpotifyConnection();

  // The callback parks the token in a one-time cookie; read it once, never from the URL.
  // A repeated call (React strict mode) returns null and must not clear what the first got.
  useEffect(() => {
    if (!isAuthorised) return;
    consumeSpotifyRefreshToken().then((token) => {
      if (token) setRefreshToken(token);
    });
  }, [isAuthorised]);

  const isChecking = status === 'checking';
  const isConnected = status === 'connected';

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 md:p-6">
      <ListPageHeader title={t('title')} />

      {refreshToken && <SpotifyConnectTokenCard token={refreshToken} />}

      {hasOAuthError && (
        <FormAlert type="error" title={t('oauthErrorTitle')} message={t('oauthErrorBody')} />
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between text-base">
            {t('statusTitle')}
            <Badge variant={isConnected ? 'completed' : 'not-started'} data-testid="spotify-status">
              {isChecking ? t('checking') : isConnected ? t('connected') : t('disconnected')}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isChecking && <Skeleton className="h-9 w-full" data-testid="spotify-skeleton" />}

          {status === 'disconnected' && (
            <div className="space-y-3">
              <p className="text-muted-foreground text-sm">{t('disconnectedHint')}</p>
              <Button asChild>
                <a href="/api/spotify/authorize">
                  <ExternalLink className="size-4" />
                  {hasOAuthError ? t('reconnect') : t('connect')}
                </a>
              </Button>
            </div>
          )}

          {isConnected && (
            <div className="space-y-3">
              <p className="text-muted-foreground text-sm">{t('connectedHint')}</p>
              <Button variant="outline" onClick={check} disabled={isTesting}>
                {isTesting && <Loader2 className="size-4 animate-spin" />}
                {t('testNowPlaying')}
              </Button>
            </div>
          )}

          {error && <FormAlert type="error" message={t(ERROR_MESSAGE[error])} />}
        </CardContent>
      </Card>

      {isConnected && track && <SpotifyConnectNowPlaying track={track} />}

      {isConnected && !track && !error && !isTesting && (
        <Card>
          <CardContent className="text-muted-foreground py-4 text-center">
            {t('nothingPlaying')}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

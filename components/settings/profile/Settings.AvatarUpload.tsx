'use client';

import { useId, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { createClient } from '@/lib/supabase/client';
import { uploadAvatar, validateAvatarFile } from '@/lib/storage/avatar';
import { isAvatarUploadEnabled } from '@/lib/storage/avatar-upload-flag';
import { initialsOf } from '../settings.helpers';

type Props = {
  userId: string;
  initialUrl: string | null;
  /** Name shown as initials while there is no picture. */
  displayName: string;
  /** Server-side validation message for the address, shown under the field. */
  urlError?: string;
  /** Called when the picture changes (typed address or a finished upload). */
  onChange?: () => void;
};

/**
 * File upload needs a Supabase Storage service. Self-hosted stacks can run
 * without one (the StudentManager stack has no storage-api container, so the
 * bucket 503s), and an upload button that always fails is worse than no button.
 * Set NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED=false there; the URL field still works
 * (and then takes any https address — see `lib/storage/avatar-upload-flag.ts`).
 */
const isUploadEnabled = isAvatarUploadEnabled();

/**
 * Avatar preview + upload button; the address field stays as the second way
 * ("albo wklej adres"). Whatever the widget lands on (a fresh upload, a typed
 * address, or the untouched initial value) goes out in the hidden `avatar_url`
 * input of the surrounding form.
 */
export function AvatarUpload({ userId, initialUrl, displayName, urlError, onChange }: Props) {
  const t = useTranslations('Settings');
  const urlId = useId();
  const [url, setUrl] = useState(initialUrl ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isUrlOpen, setIsUrlOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const showUrl = isUrlOpen || !isUploadEnabled || Boolean(urlError);

  const resetFileInput = () => {
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const validation = validateAvatarFile(file);
    if (!validation.valid) {
      setError(validation.error ?? t('avatarInvalidFileFallback'));
      resetFileInput();
      return;
    }

    setIsUploading(true);
    try {
      const result = await uploadAvatar(createClient(), userId, file);
      if ('error' in result) {
        setError(result.error);
      } else {
        setUrl(result.url);
        onChange?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('avatarUploadFailedFallback'));
    } finally {
      setIsUploading(false);
      resetFileInput();
    }
  };

  return (
    <div className="space-y-3">
      <input type="hidden" name="avatar_url" value={url} readOnly />
      <div className="flex flex-wrap items-center gap-3">
        <Avatar className="size-14 border border-[var(--rule)]">
          <AvatarImage src={url || undefined} alt="" />
          <AvatarFallback className="bg-[var(--gold-tint)] font-[family-name:var(--mono)] text-sm text-[var(--gold-2)]">
            {initialsOf(displayName)}
          </AvatarFallback>
        </Avatar>
        {isUploadEnabled && (
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploading && <Loader2 className="animate-spin" aria-hidden="true" />}
              {isUploading ? t('avatarUploadingButton') : t('avatarUploadButton')}
            </Button>
            <Input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              disabled={isUploading}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
            />
            <Button
              type="button"
              variant="link"
              size="sm"
              aria-expanded={showUrl}
              aria-controls={urlId}
              onClick={() => setIsUrlOpen((open) => !open)}
            >
              {t('avatarPasteUrl')}
            </Button>
          </>
        )}
      </div>
      {showUrl && (
        <div id={urlId}>
          <Input
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              onChange?.();
            }}
            placeholder={t('avatarUrlPlaceholder')}
            aria-label={t('fieldAvatarUrl')}
            aria-invalid={Boolean(urlError)}
            aria-describedby={urlError ? `${urlId}-error` : undefined}
          />
          {urlError && (
            <FieldMessage id={`${urlId}-error`} tone="error">
              {urlError}
            </FieldMessage>
          )}
        </div>
      )}
      {error && (
        <Alert variant="destructive" data-testid="avatar-upload-error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

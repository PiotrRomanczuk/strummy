'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { createClient } from '@/lib/supabase/client';
import { uploadSongCover, validateSongCoverFile } from '@/lib/storage/songCover';
import { Input } from '@/components/ui/input';
import { FieldMessage } from '@/components/ui/label';
import { songDashedTileClass } from '../song-form.styles';

type Props = {
  value: string | null;
  onChange: (url: string | null) => void;
  /** Present in the edit flow — makes the object path deterministic (overwrite). */
  songId?: string;
};

/**
 * Cover-image field for the song forms. The resolved public URL lives
 * in the parent's controlled `value` (the parent carries it in a hidden
 * `cover_image_url` input and the live Preview). The URL text input stays
 * visible as a manual-entry fallback.
 *
 * File upload needs a Supabase Storage service. Stacks without one (the
 * StrummyDevelopment stack has no storage-api container) set
 * NEXT_PUBLIC_SONG_COVER_UPLOAD_ENABLED=false to hide the button; the URL field
 * still works there.
 */
const isUploadEnabled = process.env.NEXT_PUBLIC_SONG_COVER_UPLOAD_ENABLED !== 'false';

export const SongFormCoverUpload = ({ value, onChange, songId }: Props) => {
  const t = useTranslations('Songs');
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const validation = validateSongCoverFile(file);
    if (!validation.valid) {
      setError(validation.error ?? t('formCoverInvalidFileFallback'));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const supabase = createClient();
      const result = await uploadSongCover(supabase, file, songId);
      if ('error' in result) setError(result.error);
      else onChange(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('formCoverUploadFailedFallback'));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Design v2 cover row: the cover tile (★ COVER), then a dashed "+ Add".
  return (
    <div>
      <div className="grid grid-cols-5 gap-2.5">
        {value && (
          <div className="relative aspect-square overflow-hidden rounded-lg bg-[var(--rule-2)]">
            {/* eslint-disable-next-line @next/next/no-img-element -- arbitrary external URL */}
            <img src={value} alt="" className="size-full object-cover" />
            <span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 py-0.5 font-mono text-[11px] tracking-[0.08em] text-[var(--gold-dim)]">
              ★ {t('formCoverBadge')}
            </span>
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label={t('formRemoveCoverImageAria')}
              className="ui-tap absolute top-1.5 right-1.5 size-5 cursor-pointer rounded-full bg-black/60 text-xs leading-none text-white"
            >
              ×
            </button>
          </div>
        )}
        {isUploadEnabled && (
          <label className={`${songDashedTileClass} ${isUploading ? 'cursor-wait' : ''}`}>
            <span className="text-sm">+</span>
            {isUploading ? t('formUploadingLabel') : t('formAddImageLabel')}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              disabled={isUploading}
              className="hidden"
            />
          </label>
        )}
      </div>
      <Input
        type="url"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        placeholder={t('formCoverUrlPlaceholder')}
        aria-label={t('formCoverUrlAria')}
        className="mt-2.5 font-mono text-xs"
      />
      {error && (
        <FieldMessage tone="error" role="alert" data-testid="song-cover-upload-error">
          {error}
        </FieldMessage>
      )}
    </div>
  );
};

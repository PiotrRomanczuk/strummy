'use client';

import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import { Field } from './Field';
import { openableHref } from './external-link.helpers';

type Props = {
  youtubeUrl: string;
  spotifyLinkUrl: string;
  ultimateGuitarLink: string;
  tiktokShortUrl: string;
  /** The rejected links, by field name. */
  errors?: Partial<Record<string, string>>;
  onYoutubeUrl: (v: string) => void;
  onSpotifyLinkUrl: (v: string) => void;
  onUltimateGuitarLink: (v: string) => void;
  onTiktokShortUrl: (v: string) => void;
};

type LinkRow = {
  name: string;
  labelKey: string;
  placeholderKey: string;
  dot: string;
  value: string;
  onChange: (v: string) => void;
};

/** Section II · Resources — four links, each with its brand dot inside the input. */
export const SongFormFieldsExternal = (p: Props) => {
  const t = useTranslations('Songs');
  const rows: LinkRow[] = [
    {
      name: 'youtube_url',
      labelKey: 'formLabelYoutubeUrl',
      placeholderKey: 'formYoutubeUrlPlaceholder',
      dot: 'bg-[var(--brand-youtube)]',
      value: p.youtubeUrl,
      onChange: p.onYoutubeUrl,
    },
    {
      name: 'spotify_link_url',
      labelKey: 'formLabelSpotifyLink',
      placeholderKey: 'formSpotifyLinkPlaceholder',
      dot: 'bg-[var(--brand-spotify)]',
      value: p.spotifyLinkUrl,
      onChange: p.onSpotifyLinkUrl,
    },
    {
      name: 'ultimate_guitar_link',
      labelKey: 'formLabelUltimateGuitar',
      placeholderKey: 'formUltimateGuitarPlaceholder',
      dot: 'bg-[var(--brand-soundcloud)]',
      value: p.ultimateGuitarLink,
      onChange: p.onUltimateGuitarLink,
    },
    {
      name: 'tiktok_short_url',
      labelKey: 'formLabelTiktokShort',
      placeholderKey: 'formTiktokShortPlaceholder',
      dot: 'bg-foreground',
      value: p.tiktokShortUrl,
      onChange: p.onTiktokShortUrl,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {rows.map((r) => (
        <Field
          key={r.name}
          label={t(r.labelKey)}
          openHref={openableHref(r.value)}
          error={p.errors?.[r.name]}
          fieldId={r.name}
        >
          <div className="relative">
            <span
              aria-hidden="true"
              className={`absolute top-1/2 left-3.5 size-2 -translate-y-1/2 rounded-full ${r.dot}`}
            />
            <Input
              id={r.name}
              name={r.name}
              type="url"
              value={r.value}
              placeholder={t(r.placeholderKey)}
              aria-label={t(r.labelKey)}
              className="pl-8 font-mono text-xs"
              onChange={(e) => r.onChange(e.target.value)}
              aria-invalid={Boolean(p.errors?.[r.name]) || undefined}
              aria-describedby={p.errors?.[r.name] ? `error-${r.name}` : undefined}
            />
          </div>
        </Field>
      ))}
    </div>
  );
};

'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

type Match = { id: string; title: string; author: string };

type Props = { title: string; author: string };

/** Advisory-only duplicate check — reuses the existing song search endpoint,
 * doesn't block saving (a teacher may legitimately want a second arrangement). */
export const SongFormDuplicateWarning = ({ title, author }: Props) => {
  const t = useTranslations('Songs');
  const [match, setMatch] = useState<Match | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!title.trim() || !author.trim()) {
      return;
    }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/song/search?q=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=5`
        );
        if (!res.ok) return;
        const body = (await res.json()) as { songs?: Match[] };
        const found = (body.songs ?? []).find(
          (s) =>
            s.title.trim().toLowerCase() === title.trim().toLowerCase() &&
            s.author.trim().toLowerCase() === author.trim().toLowerCase()
        );
        setMatch(found ?? null);
      } catch {
        // Advisory only — a failed check just means no warning shows.
      }
    }, 500);
    return () => clearTimeout(debounceRef.current);
  }, [title, author]);

  if (!match || !title.trim() || !author.trim()) return null;

  // Design v2 gold bar: the message, then a link to the existing song.
  return (
    <div
      role="status"
      className="mt-3.5 flex items-start gap-2.5 rounded-[9px] border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3.5 py-2.5 text-[13px] leading-normal"
    >
      <span className="flex-1">
        {t('formDuplicateWarningMessage', { title: match.title, author: match.author })}
      </span>
      <Link
        href={`/dashboard/songs/${match.id}`}
        className="font-medium whitespace-nowrap text-gold-ink hover:underline"
      >
        {t('formDuplicateWarningViewLink')}
      </Link>
    </div>
  );
};

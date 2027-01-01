'use client';

import { useTranslations } from 'next-intl';

import type { TeacherStudioData } from '@/types/onboarding';
import { studioInitials } from '../onboarding.helpers';

/** Live-updating studio card beside the "Your studio" step (design v2 2c). */
export const StudioPreview = ({ teacher }: { teacher: TeacherStudioData }) => {
  const t = useTranslations('Onboarding');
  const nameForInitials = teacher.studioName || teacher.displayName;
  const teaches = teacher.teaches.slice(0, 4);

  return (
    <div>
      <div className="mb-2.5 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.14em] text-[var(--ink-4)]">
        {t('studio.preview')}
      </div>
      <div className="rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-3">
        <div className="mb-3 grid size-14 place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] font-[family-name:var(--mono)] text-[17px] font-medium text-gold-ink">
          {studioInitials(nameForInitials)}
        </div>
        <div className="font-[family-name:var(--serif)] text-[19px] leading-tight text-[var(--ink)]">
          {teacher.studioName || t('studio.previewName')}
        </div>
        {teacher.tagline && (
          <div className="mt-1 font-[family-name:var(--serif)] text-[13px] italic text-[var(--ink-3)]">
            &ldquo;{teacher.tagline}&rdquo;
          </div>
        )}
        {teaches.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {teaches.map((tag) => (
              <span
                key={tag}
                className="whitespace-nowrap rounded-[5px] bg-[var(--rule-2)] px-[7px] py-0.5 font-[family-name:var(--mono)] text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--ink-3)]"
              >
                {t(`teaches.${tag}`)}
              </span>
            ))}
          </div>
        )}
        <div className="mt-3 text-[13px] text-[var(--ink-3)]">
          {t('studio.previewMeta', { minutes: teacher.defaultLessonMinutes })}
          {teacher.city && <> · {teacher.city}</>}
        </div>
      </div>
    </div>
  );
};

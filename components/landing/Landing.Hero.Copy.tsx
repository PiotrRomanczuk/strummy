'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SAMPLE_STUDENTS } from './landing.data';
import { ArrowRight, SampleAvatar } from './Landing.primitives';
import { LandingWords } from './motion/LandingWords';

type HeroRole = 'teacher' | 'student';

const ROLES: HeroRole[] = ['teacher', 'student'];

const HeroRoleToggle = ({
  role,
  onChange,
}: {
  role: HeroRole;
  onChange: (role: HeroRole) => void;
}) => {
  const t = useTranslations('Landing.hero');

  return (
    <div
      role="tablist"
      aria-label={t('toggleTeacher') + ' / ' + t('toggleStudent')}
      className="inline-flex gap-0.5 rounded-full border border-[var(--rule)] bg-[var(--paper)] p-[3px]"
    >
      {ROLES.map((r) => (
        <button
          key={r}
          type="button"
          role="tab"
          aria-selected={role === r}
          onClick={() => onChange(r)}
          className={cn(
            'cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] font-medium max-md:min-h-11',
            role === r
              ? 'bg-[var(--ink)] text-[var(--ivory)] dark:bg-[var(--gold)]'
              : 'text-[var(--ink-3)]'
          )}
        >
          {t(r === 'teacher' ? 'toggleTeacher' : 'toggleStudent')}
        </button>
      ))}
    </div>
  );
};

const HeroSocialProof = ({ role }: { role: HeroRole }) => {
  const t = useTranslations('Landing.hero');

  return (
    <div className="mt-6 flex items-center gap-3 text-[12.5px] text-[var(--ink-4)]">
      <div className="flex -space-x-2">
        {SAMPLE_STUDENTS.slice(0, 3).map((s) => (
          <span key={s.avatar} className="inline-flex rounded-full border-2 border-[var(--ivory)]">
            <SampleAvatar s={s} size={26} />
          </span>
        ))}
      </div>
      <span>
        {t(`${role}.builtByPrefix`)}
        <b className="font-medium text-[var(--ink-2)]">{t(`${role}.builtBySuffix`)}</b>
      </span>
    </div>
  );
};

/** Hero text + role toggle (teacher / student). Client-only: the two copy sets swap on click. */
export const HeroCopy = () => {
  const t = useTranslations('Landing.hero');
  const [role, setRole] = useState<HeroRole>('teacher');

  return (
    <div>
      <HeroRoleToggle role={role} onChange={setRole} />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--gold-tint)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--gold-2)]">
          {t('badge')}
        </span>
        <span className="text-xs text-[var(--ink-4)]">{t(`${role}.badgeSub`)}</span>
      </div>

      <h1 className="mt-3 mb-0 text-balance font-[family-name:var(--serif)] text-[clamp(38px,4.6vw,64px)] font-normal leading-[1.06] tracking-[-0.025em] text-[var(--ink)]">
        <LandingWords
          key={role}
          parts={[
            { text: t(`${role}.headlinePrefix`) },
            { text: t(`${role}.headlineEmphasis`), emphasis: true },
            { text: t(`${role}.headlineSuffix`) },
          ]}
        />
      </h1>

      <p className="mt-5 mb-0 max-w-[480px] text-pretty text-[17px] leading-relaxed text-[var(--ink-3)]">
        {t(`${role}.subheadline`)}
      </p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
        <Button asChild size="lg">
          <Link href="/sign-in?demo=true">
            {t('startFree')}
            <ArrowRight />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/for-teachers">{t('seeHowItWorks')}</Link>
        </Button>
      </div>

      <HeroSocialProof role={role} />
    </div>
  );
};

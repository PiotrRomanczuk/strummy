import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Header of the checklist. The student's own page reads as a page heading
 * (design v2, 4a); inside the teacher's student card it stays a card header.
 */
export const SkillsChecklistHeader = ({
  isStudentView,
  eyebrow,
  title,
  intro,
  children,
}: {
  isStudentView: boolean;
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) => {
  const Title = 'h1';
  return (
    <div className={cn(isStudentView ? 'pb-1' : 'px-4 pt-5 sm:px-6')}>
      {isStudentView && (
        <>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--gold-2)]">
            {eyebrow}
          </div>
          <Title className="m-0 mt-1 font-[family-name:var(--serif)] text-[28px] font-normal leading-[1.1] tracking-[-0.02em] text-[var(--ink)] sm:text-[32px]">
            {title}
          </Title>
        </>
      )}
      <p className={cn('m-0 mb-4 text-[13px] text-[var(--ink-3)]', isStudentView && 'mt-2')}>
        {intro}
      </p>
      {children}
    </div>
  );
};

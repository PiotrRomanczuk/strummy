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
  const Title = isStudentView ? 'h1' : 'h2';
  return (
    <div className={cn(isStudentView ? 'pb-1' : 'px-4 pt-5 sm:px-6')}>
      <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--gold-2)]">
        {eyebrow}
      </div>
      <Title
        className={cn(
          'm-0 mt-1 font-[family-name:var(--serif)] font-normal tracking-[-0.02em] text-[var(--ink)]',
          isStudentView ? 'text-[28px] leading-[1.1] sm:text-[32px]' : 'text-[22px] leading-tight'
        )}
      >
        {title}
      </Title>
      <p className="m-0 mt-2 mb-4 text-[13px] text-[var(--ink-3)]">{intro}</p>
      {children}
    </div>
  );
};

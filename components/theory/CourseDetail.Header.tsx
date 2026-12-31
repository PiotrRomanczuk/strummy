import type { ReactNode } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { TheoryLevelBadge } from './TheoryLevelBadge';

interface CourseDetailHeaderProps {
  courseId: string;
  title: string;
  description: string | null;
  level: string;
  isPublished: boolean;
  isStarter: boolean;
  chapterCount: number;
  isStaff: boolean;
  /** The author or an admin: the edit buttons. */
  canEdit: boolean;
  /** Extra author actions after "Edit" and "+ Chapter" (the "More" menu goes here). */
  moreActions?: ReactNode;
}

/** Course page header, design v2 2a/2b: back link, badges, title, summary, author actions. */
export function CourseDetailHeader({
  courseId,
  title,
  description,
  level,
  isPublished,
  isStarter,
  chapterCount,
  isStaff,
  canEdit,
  moreActions,
}: CourseDetailHeaderProps) {
  const t = useTranslations('Theory');
  const chapters = t('courseCardChapterCount', { count: chapterCount });

  return (
    <header className="space-y-3">
      <Link
        href="/dashboard/theory"
        className="inline-block text-sm text-muted-foreground hover:underline max-md:py-2"
      >
        ← {t('courseListTitle')}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <TheoryLevelBadge level={level} />
            {isStaff && (
              <ToneBadge tone={isPublished ? 'success' : 'neutral'}>
                {isPublished ? t('courseDetailPublished') : t('courseDetailDraft')}
              </ToneBadge>
            )}
            {isStaff && isStarter && <ToneBadge tone="gold">{t('courseStarter')}</ToneBadge>}
          </div>
          <ListPageHeader
            title={title}
            subtitle={description ? `${description} · ${chapters}` : chapters}
          />
          {isStaff && !canEdit && (
            <p className="text-sm text-muted-foreground">
              {t(isStarter ? 'courseReadOnlyStarter' : 'courseReadOnly')}
            </p>
          )}
        </div>
        {canEdit && <AuthorActions courseId={courseId}>{moreActions}</AuthorActions>}
      </div>
    </header>
  );
}

function AuthorActions({ courseId, children }: { courseId: string; children: ReactNode }) {
  const t = useTranslations('Theory');
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Button size="sm" variant="outline" asChild>
        <Link href={`/dashboard/theory/${courseId}/edit`}>{t('courseDetailEditButton')}</Link>
      </Button>
      <Button size="sm" asChild>
        <Link href={`/dashboard/theory/${courseId}/new`}>
          <Plus aria-hidden="true" />
          {t('courseDetailAddChapterButton')}
        </Link>
      </Button>
      {children}
    </div>
  );
}

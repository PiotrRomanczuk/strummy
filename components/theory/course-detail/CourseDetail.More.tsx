'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { updateTheoryCourse } from '@/app/dashboard/theory/actions';
import { CourseDeleteDialog } from './CourseDetail.Delete';

/**
 * Deleting a course fails on the database side today (OpenProject #3432), so
 * the menu hides the option until that is fixed. Flip to true with the fix.
 */
const IS_COURSE_DELETE_ENABLED = false;

interface CourseDetailMoreProps {
  courseId: string;
  title: string;
  description: string | null;
  coverImageUrl: string | null;
  level: string;
  isPublished: boolean;
  chapterCount: number;
  studentCount: number;
}

/** "More" menu on the course page (design v2 2b): publish toggle and (later) delete. */
export function CourseDetailMore(props: CourseDetailMoreProps) {
  const { courseId, title, description, coverImageUrl, level, isPublished } = props;
  const t = useTranslations('Theory');
  const router = useRouter();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const togglePublished = async () => {
    setIsBusy(true);
    const result = await updateTheoryCourse(courseId, {
      title,
      description: description ?? undefined,
      cover_image_url: coverImageUrl ?? undefined,
      level,
      is_published: !isPublished,
    }).catch(() => ({ success: false as const }));
    setIsBusy(false);
    if (!result.success) {
      toast.error(t('courseMoreError'));
      return;
    }
    toast.success(isPublished ? t('courseMoreUnpublishedToast') : t('courseMorePublishedToast'));
    router.refresh();
  };

  return (
    <>
      <CourseMoreMenu
        isPublished={isPublished}
        isBusy={isBusy}
        onTogglePublished={togglePublished}
        onDelete={() => setIsDeleteOpen(true)}
      />
      {IS_COURSE_DELETE_ENABLED && (
        <CourseDeleteDialog
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          courseId={courseId}
          title={title}
          chapterCount={props.chapterCount}
          studentCount={props.studentCount}
        />
      )}
    </>
  );
}

interface CourseMoreMenuProps {
  isPublished: boolean;
  isBusy: boolean;
  onTogglePublished: () => void;
  onDelete: () => void;
}

function CourseMoreMenu({ isPublished, isBusy, onTogglePublished, onDelete }: CourseMoreMenuProps) {
  const t = useTranslations('Theory');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" disabled={isBusy} aria-label={t('courseMoreLabel')}>
          <MoreHorizontal aria-hidden="true" />
          <span className="max-sm:sr-only">{t('courseMoreButton')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onTogglePublished}>
          {isPublished ? t('courseMoreUnpublish') : t('courseMorePublish')}
        </DropdownMenuItem>
        {IS_COURSE_DELETE_ENABLED && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              {t('courseMoreDelete')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

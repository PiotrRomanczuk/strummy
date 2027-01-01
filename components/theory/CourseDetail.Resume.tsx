import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { countDone, resumeChapter, type OutlineChapter } from './theory-progress.helpers';

interface CourseDetailResumeProps {
  courseId: string;
  outline: OutlineChapter[];
}

/** Student's place in the course: how many chapters are finished and the one to carry on with. */
export function CourseDetailResume({ courseId, outline }: CourseDetailResumeProps) {
  const t = useTranslations('Theory');
  const resume = resumeChapter(outline);
  if (!resume) return null;

  const done = countDone(outline);
  const total = outline.length;
  const position = outline.indexOf(resume) + 1;
  const progress = t('courseProgress', { done, total });

  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('courseResume', { position })}
        </p>
        <p className="line-clamp-1 font-medium">{resume.title}</p>
        <div className="flex items-center gap-2">
          <Progress
            value={Math.round((done / total) * 100)}
            aria-label={progress}
            className="h-1.5 w-40"
          />
          <span className="text-xs text-muted-foreground">{progress}</span>
        </div>
      </div>
      <Button asChild className="max-md:min-h-12 max-md:w-full">
        <Link href={`/dashboard/theory/${courseId}/${resume.id}`}>{t('courseResumeAction')}</Link>
      </Button>
    </section>
  );
}

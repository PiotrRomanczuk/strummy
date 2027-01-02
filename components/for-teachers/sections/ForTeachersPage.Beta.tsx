import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { CARD, CONTAINER, PANEL } from './for-teachers-page.styles';
import { goldWords, SectionHeading } from './ForTeachersPage.Heading';

const POINTS = ['who', 'start', 'price', 'ask', 'limits'] as const;

/** What this is, said plainly: five labelled cards beside a photo. */
export const Beta = () => {
  const t = useTranslations('ForTeachers.beta');

  return (
    <section data-testid="for-teachers-beta" className={`${PANEL} lg:col-start-1 lg:row-start-4`}>
      <div className={CONTAINER}>
        <SectionHeading eyebrow={t('eyebrow')}>
          {t.rich('heading', { em: goldWords })}
        </SectionHeading>
        <div className="mt-6 grid gap-3 lg:mt-9 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.7fr)] lg:gap-5">
          {/* The cards set the height on a desktop; the photo only fills it. */}
          <div className="relative h-[200px] overflow-hidden rounded-[14px] lg:h-auto">
            <Image
              src="/for-teachers/hands-fretboard.jpg"
              alt={t('photoAlt')}
              fill
              // The box is tall and narrow on a desktop: `object-cover` scales the
              // 3:2 picture to its height (about 490px), not to its width.
              sizes="(min-width: 1024px) 740px, 100vw"
              className="object-cover"
            />
          </div>
          <div className="grid gap-3 lg:grid-cols-2 lg:gap-5">
            {POINTS.map((point) => (
              <article
                key={point}
                className={cn(CARD, point === 'limits' && 'bg-[var(--ivory)] lg:col-span-2')}
              >
                <h3 className="m-0 font-[family-name:var(--mono)] text-xs font-medium tracking-[.1em] text-[var(--gold-ink)]">
                  {t(`${point}.label`)}
                </h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-[var(--ink-3)]">
                  {t(`${point}.body`)}
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

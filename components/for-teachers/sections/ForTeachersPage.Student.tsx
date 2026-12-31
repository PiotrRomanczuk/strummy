import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { CONTAINER, PHONE_FRAME } from './for-teachers-page.styles';
import { SectionHeading } from './ForTeachersPage.Heading';

const POINTS = ['assignment', 'songs', 'nextLesson'] as const;

/** The lesson photo with the student's screen over its lower right corner. */
export const Student = () => {
  const t = useTranslations('ForTeachers.student');

  return (
    <section className="py-10 lg:col-start-1 lg:row-start-3 lg:py-[72px]">
      {/* A phone reads words, picture, points; a desktop puts the picture beside both. */}
      <div
        className={`${CONTAINER} grid gap-x-[72px] gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]`}
      >
        <div className="lg:col-start-2 lg:row-start-1 lg:self-end">
          <SectionHeading eyebrow={t('eyebrow')}>{t('heading')}</SectionHeading>
          <p className="mt-3.5 text-[15.5px] leading-relaxed text-[var(--ink-3)]">{t('lede')}</p>
        </div>

        <div className="relative lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-center lg:pb-14">
          <Image
            src="/for-teachers/lesson-tablet.jpg"
            alt={t('photoAlt')}
            width={1400}
            height={788}
            sizes="(min-width: 1024px) 470px, 100vw"
            className="aspect-[4/3] w-full rounded-[14px] border border-[var(--rule)] object-cover"
          />
          <div className="relative mx-auto -mt-[72px] w-[224px] lg:absolute lg:-right-4 lg:bottom-0 lg:mt-0">
            <Image
              src="/for-teachers/student-home.png"
              alt={t('screenAlt')}
              width={780}
              height={1060}
              sizes="224px"
              className={PHONE_FRAME}
            />
          </div>
        </div>

        <ul className="grid gap-3.5 text-[15.5px] leading-relaxed lg:col-start-2 lg:row-start-2 lg:self-start">
          {POINTS.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span
                aria-hidden
                className="mt-1 size-4 flex-none rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)]"
              />
              {t(point)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { CARD, CONTAINER, PANEL, PHONE_FRAME } from './for-teachers-page.styles';
import { goldWords, SectionHeading } from './ForTeachersPage.Heading';

// Sizes are the pictures' own, so nothing shifts while they load.
const CARDS = [
  { key: 'afterLesson', src: '/for-teachers/after-lesson.png', height: 1240 },
  { key: 'songs', src: '/for-teachers/student-songs.png', height: 1120 },
  { key: 'homework', src: '/for-teachers/homework.png', height: 1040 },
] as const;

/** The three things a teacher does after a lesson, each with its real screen. */
export const Does = () => {
  const t = useTranslations('ForTeachers.does');

  return (
    <section className={`${PANEL} lg:col-start-1 lg:row-start-2`}>
      <div className={CONTAINER}>
        <SectionHeading eyebrow={t('eyebrow')}>
          {t.rich('heading', { em: goldWords })}
        </SectionHeading>
        <div className="mt-6 grid gap-3 lg:mt-9 lg:grid-cols-3 lg:gap-5">
          {CARDS.map(({ key, src, height }, index) => (
            <article key={key} className={CARD}>
              <p
                aria-hidden
                className="font-[family-name:var(--mono)] text-xs font-medium tracking-[.1em] text-[var(--gold-ink)]"
              >
                {`0${index + 1}`}
              </p>
              <h3 className="mt-2.5 mb-2 font-[family-name:var(--serif)] text-[21px] leading-tight font-normal">
                {t(`${key}.title`)}
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-3)]">{t(`${key}.body`)}</p>
              <div className="mx-auto mt-4 max-w-[280px]">
                <Image
                  src={src}
                  alt={t(`${key}.alt`)}
                  width={780}
                  height={height}
                  sizes="280px"
                  className={PHONE_FRAME}
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { BUTTON } from './for-teachers-page.styles';
import { DemoLink } from './ForTeachersPage.DemoLink';

/**
 * The band over the dark photo. It carries the dark palette in both themes, and
 * the photo stays at 30% so text keeps 4.5:1 even over its brightest pixel.
 * On a phone it is only the heading of the form that follows it.
 */
export const Closing = ({ isDemoOffered }: { isDemoOffered: boolean }) => {
  const t = useTranslations('ForTeachers.demo');

  return (
    <section className="theme-strummy theme-dark relative overflow-hidden px-5 py-14 text-center lg:col-start-1 lg:row-start-5 lg:py-[104px]">
      <Image
        src="/for-teachers/player-dark.jpg"
        alt=""
        fill
        sizes="100vw"
        className="object-cover opacity-30"
      />
      <div className="relative">
        <h2 className="mx-auto max-w-[760px] font-[family-name:var(--serif)] text-[27px] leading-[1.12] font-normal tracking-[-0.025em] text-[var(--ink)] lg:text-[38px]">
          {t('heading')}
        </h2>
        <p className="mt-3 text-base leading-relaxed text-[var(--ink-2)]">{t('line')}</p>
        <div className="hidden flex-col items-center lg:flex">
          <a
            href="#umow"
            className={`${BUTTON} mt-6 bg-[var(--gold)] text-[var(--ivory)] hover:bg-[var(--gold-2)]`}
          >
            {t('cta')}
          </a>
          {isDemoOffered && (
            <DemoLink tone="band" testId="for-teachers-demo-link-band" className="mt-5" />
          )}
        </div>
      </div>
    </section>
  );
};

import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { BUTTON, CONTAINER, EYEBROW } from './for-teachers-page.styles';
import { goldWords } from './ForTeachersPage.Heading';

/**
 * Headline, main button and who is speaking. On a desktop the form card is laid
 * over the right-hand side of this section, so the text stops before it.
 */
export const Opening = () => {
  const t = useTranslations('ForTeachers.hero');

  return (
    <section className="border-b border-[var(--rule)] pt-7 pb-7 lg:col-start-1 lg:row-start-1 lg:pt-14 lg:pb-[72px]">
      <div className={CONTAINER}>
        <div className="lg:pr-[516px]">
          <p className={EYEBROW}>{t('eyebrow')}</p>
          <h1 className="m-0 font-[family-name:var(--serif)] text-[36px] leading-[1.04] font-normal tracking-[-0.03em] lg:text-[48px]">
            {t.rich('headline', { em: goldWords })}
          </h1>
          <p className="mt-[18px] max-w-[520px] text-[15px] leading-relaxed text-[var(--ink-3)] lg:text-[17px]">
            {t('lede')}
          </p>
          <a
            href="#umow"
            data-testid="for-teachers-book"
            className={`${BUTTON} mt-6 bg-[var(--ink)] text-[var(--paper)] hover:bg-[var(--ink-2)]`}
          >
            {t('cta')}
          </a>
          <div className="mt-[26px] flex max-w-[520px] items-center gap-3.5">
            <Image
              src="/landing/founder.jpg"
              alt={t('photoAlt')}
              width={64}
              height={64}
              className="size-16 flex-none rounded-full border border-[var(--gold-dim)] object-cover"
            />
            <p className="text-[13.5px] leading-relaxed text-[var(--ink-3)]">
              {t.rich('caption', {
                name: (chunks) => <b className="font-semibold text-[var(--ink)]">{chunks}</b>,
              })}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

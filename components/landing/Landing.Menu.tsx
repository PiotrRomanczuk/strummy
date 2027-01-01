'use client';

import { ChevronRight, Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { dashboardFontVariables } from '@/lib/config/dashboard-fonts';
import { LandingMenuActions } from './Landing.Menu.Actions';
import { LandingMenuLanguage } from './Landing.Menu.Language';
import { Wordmark } from './Landing.primitives';

type Anchor = { label: string; href: string };

const ROW =
  'flex items-center justify-between border-b border-[var(--rule)] py-4 font-[family-name:var(--serif)] text-lg text-[var(--ink)] no-underline';

/** Full-screen menu for phones (design 1c). The sheet is portalled, so it re-applies the theme. */
export const LandingMenu = ({ anchors }: { anchors: Anchor[] }) => {
  const t = useTranslations('Landing.nav');
  const links = [...anchors, { label: t('fretboard'), href: '/fretboard' }];

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="min-[861px]:hidden"
          aria-label={t('menu')}
          data-testid="landing-menu-open"
        >
          <Menu />
        </Button>
      </SheetTrigger>
      {/* `[&>button]:hidden` drops the built-in corner X; the design has a labelled close. */}
      <SheetContent
        side="top"
        aria-describedby={undefined}
        className={`theme-strummy ${dashboardFontVariables} h-dvh gap-0 overflow-y-auto border-0 [&>button]:hidden`}
      >
        <SheetTitle className="sr-only">{t('menu')}</SheetTitle>
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--rule)] px-5">
          <Wordmark />
          <SheetClose asChild>
            <Button variant="ghost" size="sm">
              {t('close')}
              <X />
            </Button>
          </SheetClose>
        </div>
        <nav className="flex-1 px-5 py-2">
          {links.map((l) => (
            <SheetClose key={l.href} asChild>
              <a href={l.href} className={ROW}>
                {l.label}
                <ChevronRight className="size-4 text-[var(--ink-4)]" aria-hidden />
              </a>
            </SheetClose>
          ))}
          <LandingMenuLanguage />
        </nav>
        <LandingMenuActions />
      </SheetContent>
    </Sheet>
  );
};

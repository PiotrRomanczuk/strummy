import type { Page } from '@playwright/test';

/**
 * What one screen looks like against the mobile standard
 * (docs/DESIGN_SYSTEM.md §10). Numbers only: the verdict is made in
 * `verdict()` so the thresholds sit in one place.
 */
export type Sample = { what: string; size: string };
export type Measurement = {
  overflowPx: number;
  overflowing: Sample[];
  targets: number;
  targetsUnder44: number;
  targetsUnder28: number;
  smallTargets: Sample[];
  textUnder11: number;
  smallText: Sample[];
  fields: number;
  fieldsUnder16: number;
  bodyChars: number;
  bodyCharsUnder17: number;
  /** The same counts for app chrome (top bar, menus) outside <main>. */
  shell: { targetsUnder44: number; targetsUnder28: number; textUnder11: number; samples: Sample[] };
  h1: { count: number; text: string; fontSize: number; fontFamily: string; chars: number };
};

/** Runs in the page. Reads the whole document, not only the first viewport. */
export function measureInPage(): Measurement {
  const vw = window.innerWidth;
  const label = (el: Element): string => {
    const text = (el.getAttribute('aria-label') || el.textContent || '')
      .trim()
      .replace(/\s+/g, ' ');
    const cls = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${text.slice(0, 40)}"`;
  };
  const isShown = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) return false; // also drops sr-only skip links
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  /** Inside a container that scrolls sideways on purpose (a table, a board). */
  const inScroller = (el: Element): boolean => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) return true;
    }
    return false;
  };

  const shown = Array.from(document.body.querySelectorAll('*')).filter(
    (el) => !el.closest('nextjs-portal, [data-nextjs-toast], [data-audit-ignore]') && isShown(el)
  );
  // The page is what sits in <main>; the chrome around it is counted apart, so
  // one small control in the top bar does not fail every screen of the app.
  const main = document.querySelector('main');
  const all = main ? shown.filter((el) => main.contains(el)) : shown;
  const chrome = main ? shown.filter((el) => !main.contains(el)) : [];

  const overflowing = all
    .filter((el) => el.getBoundingClientRect().right > vw + 1 && !inScroller(el))
    .filter((el, _, list) => !list.some((other) => other !== el && other.contains(el)))
    .map((el) => ({
      what: label(el),
      size: `${Math.round(el.getBoundingClientRect().right - vw)}px past`,
    }));

  const targetSel =
    'a[href], button, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="menuitem"], input, select, textarea, summary';
  const isTarget = (el: Element): boolean =>
    el.matches(targetSel) && !(el as HTMLButtonElement).disabled;
  const targets = all.filter(isTarget);
  const hit = (el: Element): DOMRect => {
    const input = el as HTMLInputElement;
    const wrap = input.type === 'checkbox' || input.type === 'radio' ? el.closest('label') : null;
    return (wrap ?? el).getBoundingClientRect();
  };
  /** A link inside running text: WCAG 2.5.8 and the HIG leave these out. */
  const isInlineLink = (el: Element): boolean =>
    el.tagName === 'A' &&
    getComputedStyle(el).display === 'inline' &&
    !!el.parentElement?.textContent &&
    el.parentElement.textContent.trim().length > (el.textContent ?? '').trim().length + 20;
  const sized = targets.filter((el) => !isInlineLink(el)).map((el) => ({ el, r: hit(el) }));
  const isUnder = (r: DOMRect, px: number): boolean => r.width < px - 0.5 || r.height < px - 0.5;
  const under44 = sized.filter(({ r }) => isUnder(r, 44));
  const under28 = sized.filter(({ r }) => isUnder(r, 28));
  const chromeTargets = chrome.filter(isTarget).map((el) => ({ el, r: hit(el) }));

  const hasOwnText = (el: Element): boolean =>
    Array.from(el.childNodes).some(
      (n) => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0
    );
  const textEls = all.filter(hasOwnText);
  const ownChars = (el: Element): number =>
    Array.from(el.childNodes).reduce(
      (n, c) => n + (c.nodeType === 3 ? (c.textContent ?? '').trim().length : 0),
      0
    );
  const fontPx = (el: Element): number => parseFloat(getComputedStyle(el).fontSize);
  const tiny = textEls.filter((el) => fontPx(el) < 11);
  const fields = all.filter((el) =>
    el.matches(
      'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden]), select, textarea'
    )
  );
  const h1s = shown.filter((el) => el.tagName === 'H1');
  const h1 = h1s[0];

  return {
    overflowPx: Math.max(0, document.documentElement.scrollWidth - vw),
    overflowing: overflowing.slice(0, 8),
    targets: sized.length,
    targetsUnder44: under44.length,
    targetsUnder28: under28.length,
    smallTargets: under44.slice(0, 12).map(({ el, r }) => ({
      what: label(el),
      size: `${Math.round(r.width)}x${Math.round(r.height)}`,
    })),
    textUnder11: tiny.length,
    smallText: tiny.slice(0, 8).map((el) => ({ what: label(el), size: `${fontPx(el)}px` })),
    fields: fields.length,
    fieldsUnder16: fields.filter((el) => fontPx(el) < 16).length,
    bodyChars: textEls.reduce((n, el) => n + ownChars(el), 0),
    bodyCharsUnder17: textEls
      .filter((el) => fontPx(el) < 17)
      .reduce((n, el) => n + ownChars(el), 0),
    shell: {
      targetsUnder44: chromeTargets.filter(({ r }) => isUnder(r, 44)).length,
      targetsUnder28: chromeTargets.filter(({ r }) => isUnder(r, 28)).length,
      textUnder11: chrome.filter((el) => hasOwnText(el) && fontPx(el) < 11).length,
      samples: chromeTargets
        .filter(({ r }) => isUnder(r, 44))
        .slice(0, 8)
        .map(({ el, r }) => ({
          what: label(el),
          size: `${Math.round(r.width)}x${Math.round(r.height)}`,
        })),
    },
    h1: {
      count: h1s.length,
      text: (h1?.textContent ?? '').trim().slice(0, 60),
      fontSize: h1 ? fontPx(h1) : 0,
      fontFamily: h1 ? getComputedStyle(h1).fontFamily.split(',')[0].replace(/["']/g, '') : '',
      chars: (h1?.textContent ?? '').trim().length,
    },
  };
}

export const measure = (page: Page): Promise<Measurement> => page.evaluate(measureInPage);

export type Verdict = 'Zgodna' | 'Częściowo' | 'Niezgodna';

/**
 * Hard failures (things a user hits): sideways scroll, a control under the
 * HIG minimum of 28pt, text under 11pt, a field that makes iOS zoom.
 * Soft: controls between 28 and 44pt, more than one h1 or none, and on app
 * screens (not marketing pages) a title over the HIG's 15 characters.
 */
export function verdict(
  m: Measurement,
  isAppScreen = true
): { verdict: Verdict; hard: string[]; soft: string[] } {
  const hard: string[] = [];
  const soft: string[] = [];
  if (m.overflowPx > 1) hard.push(`przewijanie w poziomie ${m.overflowPx}px`);
  if (m.targetsUnder28) hard.push(`${m.targetsUnder28} kontrolek poniżej 28pt`);
  if (m.textUnder11) hard.push(`${m.textUnder11} tekstów poniżej 11pt`);
  if (m.fieldsUnder16) hard.push(`${m.fieldsUnder16} pól poniżej 16px`);
  const mid = m.targetsUnder44 - m.targetsUnder28;
  if (mid) soft.push(`${mid} kontrolek 28–43pt`);
  if (m.h1.count !== 1) soft.push(`${m.h1.count} nagłówków h1`);
  if (isAppScreen && m.h1.chars > 15) soft.push(`tytuł ${m.h1.chars} znaków`);
  return { verdict: hard.length ? 'Niezgodna' : soft.length ? 'Częściowo' : 'Zgodna', hard, soft };
}

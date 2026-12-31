/** Classes shared by the sections of the teacher page. */
export const CONTAINER = 'mx-auto w-full max-w-[1200px] px-5 lg:px-[72px]';
export const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]';
export const EYEBROW =
  'mb-3 font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.14em] text-[var(--gold-ink)] uppercase';
export const H2 =
  'm-0 text-balance font-[family-name:var(--serif)] text-[27px] leading-[1.12] font-normal tracking-[-0.025em] lg:text-[38px]';
export const CARD = 'rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-6';
export const PANEL = 'border-y border-[var(--rule)] bg-[var(--paper)] py-10 lg:py-[72px]';
/** A screenshot framed like the phone it was taken on. */
export const PHONE_FRAME =
  'h-auto w-full overflow-hidden rounded-[26px] border border-[var(--rule)] bg-[var(--ivory)] shadow-[var(--shadow-md)]';
export const BUTTON = `inline-flex min-h-12 items-center justify-center rounded-lg px-5 text-[14.5px] font-medium no-underline ${FOCUS}`;
export const DEMO_LINK = `inline-flex min-h-11 items-center rounded-lg text-[15px] font-medium no-underline hover:underline ${FOCUS}`;
export const DEMO_HREF = '/sign-in?demo=true';

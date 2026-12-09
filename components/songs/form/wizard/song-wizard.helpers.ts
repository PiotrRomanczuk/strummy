export const WIZARD_STEPS = 4;

export type WizardStep = 1 | 2 | 3 | 4;

/** Phone wizard step of each field the server can reject; `_form` belongs to none. */
const FIELD_STEP: Record<string, WizardStep> = {
  title: 1,
  author: 1,
  level: 1,
  key: 1,
  category: 1,
  youtube_url: 2,
  spotify_link_url: 2,
  ultimate_guitar_link: 2,
  tiktok_short_url: 2,
  capo_fret: 3,
  tempo: 3,
  time_signature: 3,
  release_year: 3,
  strumming_pattern: 3,
  chords: 3,
  lyrics_with_chords: 4,
  tab_notation: 4,
  notes: 4,
  cover_image_url: 4,
};

/** The lowest wizard step holding a rejected field, or null when no field is named. */
export const firstErrorStep = (errors: Record<string, unknown> | undefined): number | null => {
  const steps = Object.keys(errors ?? {}).flatMap((key) => FIELD_STEP[key] ?? []);
  return steps.length ? Math.min(...steps) : null;
};

const STEP_VISIBLE: Record<WizardStep, string> = {
  1: 'max-md:group-data-[step=1]/wiz:block',
  2: 'max-md:group-data-[step=2]/wiz:block',
  3: 'max-md:group-data-[step=3]/wiz:block',
  4: 'max-md:group-data-[step=4]/wiz:block',
};

/**
 * Classes of one wizard step: always shown on desktop, on phones only while it is
 * the current one. The parent needs `group/wiz` and `data-step`; the
 * `data-wizard-step` marker stays on the element for form validation.
 */
export const wizardStepClass = (step: WizardStep): string =>
  `ui-wizard-step max-md:hidden ${STEP_VISIBLE[step]}`;

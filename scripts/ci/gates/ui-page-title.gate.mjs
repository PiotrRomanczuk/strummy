// Gate: a signed-in screen that writes its own page title (<h1>) instead of
// using the shared header (ListPageHeader for lists, FormPageHeader for forms).
// Owner decision 2026-12-09: page titles had five sizes (30–40px, italic or
// not); the header components carry the one documented scale. Public marketing
// pages (landing, for-teachers) have their own display type and are not read.
// One item per occurrence, `<path>#<n>`.
import { occurrenceItems, screenFiles } from './ui-scan.mjs';

const SKIP = [
  'components/shared/', // the header components themselves
  'components/landing/',
  'components/for-teachers/',
];
const H1 = /<h1(?=[\s/>])/g;

export const countRawTitles = (text) => [...text.matchAll(H1)].length;

const gate = {
  id: 'ui-page-title',
  title: 'Screen renders its own <h1> instead of the shared page header',
  why: 'Use ListPageHeader (lists) or FormPageHeader (forms) from components/shared: they hold the one title scale (34px Fraunces, docs/DESIGN_SYSTEM.md "Typography") plus eyebrow, count and actions. A screen that needs something they lack extends them, not its own <h1>.',
  collect(repoRoot) {
    return occurrenceItems(screenFiles(repoRoot, { skip: SKIP }), countRawTitles);
  },
};

export default gate;

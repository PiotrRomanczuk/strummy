const STRINGS = [6, 12, 18, 24, 30, 36];
const FRETS = [10, 20, 30, 40];
/** Open G: fingers on the low E (3rd fret), A (2nd fret) and high E (3rd fret). */
const FINGERS = [
  { cx: 12, cy: 25 },
  { cx: 6, cy: 35 },
  { cx: 36, cy: 35 },
];

const FINGER_STEP = 0.18;
const FINGER =
  'fill-[var(--gold)] origin-center [transform-box:fill-box] ' +
  'motion-safe:animate-[landing-pop_0.45s_cubic-bezier(0.3,1.6,0.6,1)_backwards]';

/**
 * Small chord box whose fingers land one by one, as CSS animations from the first
 * paint: the fingers are in the HTML and show without JavaScript and under
 * reduced motion. Decorative: the chord name is its label.
 */
export const LandingChordDiagram = ({ name }: { name: string }) => (
  <svg
    viewBox="0 0 42 46"
    role="img"
    aria-label={name}
    className="h-[52px] w-11 rounded-lg border border-[var(--rule)] text-[var(--ink-4)]"
  >
    <line x1="6" x2="36" y1="10" y2="10" stroke="currentColor" strokeWidth="2" />
    {FRETS.slice(1).map((y) => (
      <line key={y} x1="6" x2="36" y1={y} y2={y} stroke="currentColor" strokeWidth="0.6" />
    ))}
    {STRINGS.map((x) => (
      <line key={x} x1={x} x2={x} y1="10" y2="40" stroke="currentColor" strokeWidth="0.6" />
    ))}
    {FINGERS.map((finger, i) => (
      <circle
        key={finger.cx}
        {...finger}
        r="2.6"
        className={FINGER}
        style={{ animationDelay: `${0.6 + i * FINGER_STEP}s` }}
      />
    ))}
  </svg>
);

/**
 * The names teachers write in `songs.chords`, and the one English name for each. The field is typed by hand in
 * several dialects: "Am, G", "Bm F# A", "{G,e,b,C}", "Am-G-F-E", Polish names ("fis", "h", "H7", "G/H"), section
 * labels and repeat marks ("Refren: a d x2"). The song page, the chord map, the diagrams and the statistics all
 * read it here, so a chord is the same chord on every screen.
 *
 * Polish naming is read for H and the -is/-es endings only. A plain "B"/"b" stays the English B/Bm: the teachers'
 * fields that use it ("{G,e,b,C}") mean that, and reading it as B-flat would need the whole field to declare its
 * dialect.
 */

// Polish/German names: H is B, "is" sharpens, "es"/"s" flattens ("fis", "Cis", "es", "as").
// "f#" is "fis" typed with the sign.
const POLISH_ROOT = /^([A-Ha-h])(is|es|s|#)?(?![a-z#])/;
// After an upper-case root a chord word may follow at once: "Hm7", "Hsus4", "Fism".
const POLISH_ROOT_BEFORE_WORD = /^([A-H])(is|es|s)?(?=m|sus|dim|aug|add)/;
// The bass is a note, not a chord, so its case says nothing: "G/H", "D/fis", "d/f#", "C/bb".
const BASS = /\/([A-Ha-h])(is|es|s|#|b)?$/;
const CHORD_ROOT = /^[A-G][#b]?/;
// After the root: quality, extensions, alterations, sus/add — then an optional slash bass.
// "6/9" is an extension, not a slash bass.
const CHORD_SUFFIX = /^(?:maj|Maj|min|dim|aug|sus|add|m|M|o|°|\+|[#b]|\d|\/\d)*(?:\/[A-G][#b]?)?$/;
const SECTION_LABEL = /:$/;
// "bis" is the Polish repeat mark, not a B sharp.
const NOISE = /^(?:\|+|\/+|-+|x\d+|\d+x|N\.?C\.?|bis)$/i;

const pitchName = (letter: string, accidental: string | undefined): string => {
  const base = letter.toUpperCase() === 'H' ? 'B' : letter.toUpperCase();
  if (accidental === 'is' || accidental === '#') return `${base}#`;
  if (accidental === 'es' || accidental === 's' || accidental === 'b') return `${base}b`;
  return base;
};

/** "fis" → "F#m", "h7" → "Bm7", "Hm" → "Bm", "Cis" → "C#", "G/H" → "G/B"; anything else unchanged. */
export function englishChordName(token: string): string {
  const name = token
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(BASS, (_, letter: string, sign?: string) => `/${pitchName(letter, sign)}`);
  const match = name.match(POLISH_ROOT) ?? name.match(POLISH_ROOT_BEFORE_WORD);
  if (!match) return name;
  const [whole, letter, accidental] = match;
  const isMinorByCase = letter === letter.toLowerCase();
  const isPolish = Boolean(accidental) || letter.toUpperCase() === 'H' || isMinorByCase;
  if (!isPolish) return name;
  const rest = name.slice(whole.length);
  return `${pitchName(letter, accidental)}${isMinorByCase ? 'm' : ''}${rest}`;
}

/** An English chord name and nothing else: not a word ("Bridge"), not a tab line ("e|--0--|"). */
export function isChordName(name: string): boolean {
  const root = name.match(CHORD_ROOT)?.[0];
  return root !== undefined && CHORD_SUFFIX.test(name.slice(root.length));
}

/** What the field holds between its separators, without section labels and repeat marks. */
export const chordTokens = (field: string): string[] =>
  field
    .replace(/[{}"']/g, ' ')
    // "Am-G" is two chords: a hyphen between names is a separator, not a minor sign.
    .split(/[\s,;]+|-(?=[A-Ha-h])/)
    .filter((token) => token && !SECTION_LABEL.test(token) && !NOISE.test(token));

const capitalised = (token: string) => token.charAt(0).toUpperCase() + token.slice(1);

/** "am", "c#m7", "gmaj7": a small letter with the quality spelled out after it. */
const spellsQualityOut = (token: string) =>
  /^[a-h][#b]?m/.test(token) && isChordName(englishChordName(capitalised(token)));

/**
 * The chords of a field under their English names, in the order written, repeats included: "G,e,b,C" → G, Em, Bm, C.
 *
 * A small letter alone means minor, unless the same field spells minor out ("c#m, a, e"): there it is only a lazy
 * capital, and "a" is A major. A token with a small letter is kept only when it is a chord name, since most small
 * words are lyrics or remarks; one that starts with A–G is kept as written, even when we have no shape for it.
 */
export function chordFieldNames(field: string): string[] {
  const tokens = chordTokens(field);
  const isLazyCase = tokens.some(spellsQualityOut);
  return tokens.flatMap((token) => {
    if (/^[A-G]/.test(token)) return englishChordName(token);
    const name = englishChordName(isLazyCase ? capitalised(token) : token);
    // "dsus4", "eb": the case says nothing more about them.
    const chord = CHORD_ROOT.test(name) ? name : englishChordName(capitalised(name));
    return isChordName(chord) ? chord : [];
  });
}

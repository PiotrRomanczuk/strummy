import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type HeadlinePart = { text: string; emphasis?: boolean };

const WORD_STEP = 0.07;
const WORD_DURATION = 0.6;
/**
 * Runs from the first paint and needs no JavaScript; `backwards` holds the start state through
 * the delay. Words start dim, not invisible: the headline is the largest paint of the page.
 */
const WORD_ENTER =
  'inline-block [--landing-enter-from:0.25] [--landing-enter-y:0.35em] ' +
  'motion-safe:animate-[landing-enter_0.6s_ease-out_backwards]';

/** Whitespace stays plain text, so the heading reads the same to a screen reader and in `textContent`. */
const splitWords = (text: string) => text.split(/(\s+)/).filter(Boolean);

const Word = ({ word, index }: { word: string; index: number }) => (
  <span className={WORD_ENTER} style={{ animationDelay: `${index * WORD_STEP}s` }}>
    {word}
  </span>
);

/** The emphasised phrase gets a gold underline that draws itself like a string being tuned. */
const Emphasis = ({ children, delay }: { children: ReactNode; delay: number }) => (
  <em
    className={cn(
      'italic text-[var(--gold-2)] box-decoration-clone bg-no-repeat',
      'bg-[linear-gradient(var(--gold),var(--gold))] bg-[position:0_100%] bg-[length:100%_2px]',
      'motion-safe:animate-[landing-underline_1.1s_ease-in-out_backwards]'
    )}
    style={{ animationDelay: `${delay}s` }}
  >
    {children}
  </em>
);

type Token = { token: string; index: number | null };
type Phrase = { part: HeadlinePart; tokens: Token[]; start: number };

/** Numbers the words across all parts so the stagger runs through the whole sentence. */
const toPhrases = (parts: HeadlinePart[]): Phrase[] => {
  const phrases: Phrase[] = [];
  let next = 0;
  for (const part of parts) {
    const start = next;
    const tokens = splitWords(part.text).map((token) =>
      /^\s+$/.test(token) ? { token, index: null } : { token, index: next++ }
    );
    phrases.push({ part, tokens, start });
  }
  return phrases;
};

/**
 * Headline text that enters word by word. Plain CSS animations on text that is
 * already in the HTML: readable without JavaScript, and still under reduced motion.
 */
export const LandingWords = ({ parts }: { parts: HeadlinePart[] }) =>
  toPhrases(parts).map(({ part, tokens, start }) => {
    const words = tokens.map(({ token, index }, i) =>
      index === null ? token : <Word key={`${token}-${i}`} word={token} index={index} />
    );
    return part.emphasis ? (
      <Emphasis key={part.text} delay={start * WORD_STEP + WORD_DURATION}>
        {words}
      </Emphasis>
    ) : (
      <span key={part.text}>{words}</span>
    );
  });

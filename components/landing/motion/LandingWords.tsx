'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';

import { useReducedMotion } from '@/hooks/useReducedMotion';
import { cn } from '@/lib/utils';

export type HeadlinePart = { text: string; emphasis?: boolean };

const WORD_STEP = 0.07;
const WORD_DURATION = 0.6;

/** Whitespace stays plain text, so the heading reads the same to a screen reader and in `textContent`. */
const splitWords = (text: string) => text.split(/(\s+)/).filter(Boolean);

const Word = ({ word, index }: { word: string; index: number }) => (
  <motion.span
    className="inline-block"
    initial={{ opacity: 0, y: '0.35em' }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: WORD_DURATION, ease: 'easeOut', delay: index * WORD_STEP }}
  >
    {word}
  </motion.span>
);

/** The emphasised phrase gets a gold underline that draws itself like a string being tuned. */
const Emphasis = ({ children, delay }: { children: ReactNode; delay: number }) => (
  <motion.em
    className={cn(
      'italic text-[var(--gold-2)]',
      'bg-[linear-gradient(var(--gold),var(--gold))] bg-[position:0_100%] bg-no-repeat box-decoration-clone'
    )}
    initial={{ backgroundSize: '0% 2px' }}
    animate={{ backgroundSize: '100% 2px' }}
    transition={{ duration: 1.1, ease: 'easeInOut', delay }}
  >
    {children}
  </motion.em>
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

const STATIC_EMPHASIS =
  'italic text-[var(--gold-2)] underline decoration-[var(--gold)] decoration-2 underline-offset-4';

/**
 * Headline text that enters word by word. With reduced motion it renders as
 * plain text with a static underline.
 */
export const LandingWords = ({ parts }: { parts: HeadlinePart[] }) => {
  const isReduced = useReducedMotion();

  if (isReduced) {
    return parts.map((part) =>
      part.emphasis ? (
        <em key={part.text} className={STATIC_EMPHASIS}>
          {part.text}
        </em>
      ) : (
        <span key={part.text}>{part.text}</span>
      )
    );
  }

  return toPhrases(parts).map(({ part, tokens, start }) => {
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
};

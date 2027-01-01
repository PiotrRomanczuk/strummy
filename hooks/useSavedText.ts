'use client';

import { useRef, useState } from 'react';

import { useAutosaveTriggers } from './useAutosaveTriggers';

type SaveState =
  { kind: 'idle' } | { kind: 'saving' } | { kind: 'error' } | { kind: 'saved'; at: Date };

/**
 * The text of a field that is saved shortly after typing stops, and when it is
 * left (`useAutosaveTriggers`).
 *
 * `pageText` is what the page brought last. One field can be on a page twice
 * (the phone and the desktop layout are both mounted), so a newer text from the
 * page replaces this copy, unless it holds something that is not saved yet.
 *
 * `save` rejects when the text was not saved. Saves run one after another: the
 * text left last is the one that stays.
 */
export function useSavedText(pageText: string, save: (text: string) => Promise<void>) {
  const [text, setText] = useState(pageText);
  const [sent, setSent] = useState(pageText);
  const [fromPage, setFromPage] = useState(pageText);
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  // Texts of our own that the page has not brought yet. It can be behind: a page
  // rendered after the first save may arrive when the second one is done.
  const [awaited, setAwaited] = useState<string[]>([]);
  const queue = useRef(Promise.resolve());
  const turn = useRef(0);

  const isUnsaved = text !== sent || state.kind === 'saving' || state.kind === 'error';
  if (pageText !== fromPage) {
    setFromPage(pageText);
    const echo = awaited.lastIndexOf(pageText);
    if (echo >= 0) {
      setAwaited(awaited.slice(echo + 1));
    } else if (!isUnsaved) {
      setText(pageText);
      setSent(pageText);
    }
  }

  const commit = () => {
    if (text === sent && state.kind !== 'error') return;
    const mine = ++turn.current;
    const settle = (next: SaveState) => {
      if (mine === turn.current) setState(next);
    };
    setSent(text);
    setAwaited((texts) => [...texts, text]);
    setState({ kind: 'saving' });
    queue.current = queue.current
      .then(() => save(text))
      .then(
        () => settle({ kind: 'saved', at: new Date() }),
        () => settle({ kind: 'error' })
      );
  };

  useAutosaveTriggers(text, sent, isUnsaved, commit);

  return { text, setText, state, commit };
}

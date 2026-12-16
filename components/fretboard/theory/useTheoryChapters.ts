'use client';

import { useEffect, useState } from 'react';

import {
  listTheoryChaptersForScale,
  type TheoryChapterLink,
} from '@/app/actions/theory-scale-chapters';

/** Theory chapters that show `scaleKey`; empty while loading, when off, or on failure. */
export function useTheoryChapters(scaleKey: string, isEnabled: boolean): TheoryChapterLink[] {
  const [result, setResult] = useState<{ key: string; chapters: TheoryChapterLink[] }>({
    key: '',
    chapters: [],
  });

  useEffect(() => {
    if (!isEnabled) return;
    let isCurrent = true;
    listTheoryChaptersForScale(scaleKey)
      .then((chapters) => isCurrent && setResult({ key: scaleKey, chapters }))
      .catch(() => isCurrent && setResult({ key: scaleKey, chapters: [] }));
    return () => {
      isCurrent = false;
    };
  }, [scaleKey, isEnabled]);

  return isEnabled && result.key === scaleKey ? result.chapters : [];
}

'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import type { AIGeneration, AIGenerationType, AIGenerationFilters } from '@/types/ai-generation';
import {
  getAIGenerations,
  toggleAIGenerationStar,
  deleteAIGeneration,
} from '@/app/actions/ai-history';

const PAGE_SIZE = 20;
const INITIAL_FILTERS: AIGenerationFilters = { page: 0, pageSize: PAGE_SIZE };

/** Which row action failed last (shown as a Polish hint, never the server text). */
export type HistoryActionError = 'star' | 'delete' | null;

export function useAIGenerationHistory() {
  const [generations, setGenerations] = useState<AIGeneration[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<HistoryActionError>(null);
  const [filters, setFilters] = useState<AIGenerationFilters>(INITIAL_FILTERS);
  const [reloadKey, setReloadKey] = useState(0);
  const fetchIdRef = useRef(0);

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const hasActiveFilters = Boolean(
    filters.generationType || filters.isStarred !== undefined || filters.search
  );

  useEffect(() => {
    let cancelled = false;
    const id = ++fetchIdRef.current;

    getAIGenerations(filters)
      .catch(() => ({ data: [], total: 0, error: 'request failed' }))
      .then((result) => {
        if (cancelled || id !== fetchIdRef.current) return;
        setGenerations(result.data);
        setTotal(result.total);
        setError(result.error ?? null);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  const patchFilters = useCallback((patch: Partial<AIGenerationFilters>) => {
    setIsLoading(true);
    setActionError(null);
    setFilters((prev) => ({ ...prev, ...patch, page: patch.page ?? 0 }));
  }, []);

  const setTypeFilter = useCallback(
    (type: AIGenerationType | undefined) => patchFilters({ generationType: type }),
    [patchFilters]
  );
  const setStarredFilter = useCallback(
    (starred: boolean | undefined) => patchFilters({ isStarred: starred }),
    [patchFilters]
  );
  const setSearchFilter = useCallback(
    (search: string) => patchFilters({ search: search || undefined }),
    [patchFilters]
  );
  const setPage = useCallback((page: number) => patchFilters({ page }), [patchFilters]);

  const clearFilters = useCallback(() => {
    setIsLoading(true);
    setActionError(null);
    setFilters(INITIAL_FILTERS);
  }, []);

  const reload = useCallback(() => {
    setIsLoading(true);
    setReloadKey((key) => key + 1);
  }, []);

  /** Whether the star was saved, so an open entry changes only with its row. */
  const handleToggleStar = useCallback(async (id: string): Promise<boolean> => {
    // A lost connection rejects the call: the same failure for the reader.
    const result = await toggleAIGenerationStar(id).catch(() => ({ success: false }));
    if (!result.success) {
      setActionError('star');
      return false;
    }
    setActionError(null);
    setGenerations((prev) =>
      prev.map((g) => (g.id === id ? { ...g, is_starred: !g.is_starred } : g))
    );
    return true;
  }, []);

  const handleDelete = useCallback(async (id: string) => {
    const result = await deleteAIGeneration(id).catch(() => ({ success: false }));
    if (!result.success) {
      setActionError('delete');
      return;
    }
    setActionError(null);
    setGenerations((prev) => prev.filter((g) => g.id !== id));
    setTotal((prev) => prev - 1);
  }, []);

  return {
    generations,
    total,
    totalPages,
    isLoading,
    error,
    actionError,
    hasActiveFilters,
    filters,
    setTypeFilter,
    setStarredFilter,
    setSearchFilter,
    setPage,
    clearFilters,
    reload,
    handleToggleStar,
    handleDelete,
  };
}

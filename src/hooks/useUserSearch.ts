import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { searchUsers } from '../api/chat';
import type { UserSearchResult } from '../types/chat';

interface UseUserSearchOptions {
  query: string;
  excludeUsernames?: string[];
  debounceMs?: number;
}

export function useUserSearch({
  query,
  excludeUsernames = [],
  debounceMs = 250,
}: UseUserSearchOptions) {
  const [rawResults, setRawResults] = useState<UserSearchResult[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const requestVersionRef = useRef(0);
  const debounceRef = useRef<number | null>(null);

  const trimmedQuery = query.trim();

  const excludeSet = useMemo(
    () => new Set(excludeUsernames.map((name) => name.toLowerCase())),
    [excludeUsernames]
  );

  const reset = useCallback(() => {
    requestVersionRef.current += 1;
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setRawResults([]);
    setPage(0);
    setHasMore(false);
    setLoadingMore(false);
  }, []);

  useEffect(() => {
    const requestVersion = ++requestVersionRef.current;

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    if (!trimmedQuery) {
      return;
    }

    debounceRef.current = window.setTimeout(async () => {
      try {
        const resultPage = await searchUsers(trimmedQuery, 0);
        if (requestVersion !== requestVersionRef.current) return;
        setRawResults(resultPage.content);
        setPage(resultPage.number);
        setHasMore(!resultPage.last);
        setLoadingMore(false);
      } catch {
        // Ignore suggestion fetch failures
      }
    }, debounceMs);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [trimmedQuery, debounceMs]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !trimmedQuery || !hasMore) return;

    const requestVersion = requestVersionRef.current;
    setLoadingMore(true);
    try {
      const resultPage = await searchUsers(trimmedQuery, page + 1);
      if (requestVersion !== requestVersionRef.current) return;
      setRawResults((previous) => {
        const existingIds = new Set(previous.map((u) => u.id));
        const additions = resultPage.content.filter((u) => !existingIds.has(u.id));
        return [...previous, ...additions];
      });
      setPage(resultPage.number);
      setHasMore(!resultPage.last);
    } catch {
      // Keep current results available if loading next page fails
    } finally {
      if (requestVersion === requestVersionRef.current) {
        setLoadingMore(false);
      }
    }
  }, [trimmedQuery, loadingMore, hasMore, page]);

  const results = useMemo(() => {
    if (!trimmedQuery) return [];
    return rawResults.filter((user) => !excludeSet.has(user.username.toLowerCase()));
  }, [trimmedQuery, rawResults, excludeSet]);

  return {
    results,
    hasMore: Boolean(trimmedQuery) && hasMore,
    loadingMore: Boolean(trimmedQuery) && loadingMore,
    loadMore,
    reset,
  };
}

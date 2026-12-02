"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileEntry, FileSort, ListResponse, listFiles } from "@/utils/api";
import { TEXT } from "@/config/texts";

export const FILE_PAGE_SIZE = 400;

function uniqueEntries(entries: FileEntry[]) {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.path)) return false;
    seen.add(entry.path);
    return true;
  });
}

function loadErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : TEXT.files.errors.load;
}

export function useFileListing(path: string, sort: FileSort) {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activePathRef = useRef(path);
  const sortRef = useRef(sort);
  const requestIdRef = useRef(0);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const loadingRef = useRef(false);
  const loadingMoreRef = useRef(false);

  const applyPage = useCallback((data: ListResponse, append: boolean) => {
    pageRef.current = data.page;
    hasMoreRef.current = data.has_more;
    setHasMore(data.has_more);
    setTotal(data.total);
    setEntries((current) =>
      append ? uniqueEntries([...current, ...data.entries]) : data.entries
    );
  }, []);

  const loadFirstPage = useCallback(
    async (targetPath: string) => {
      const requestId = ++requestIdRef.current;
      const { field, direction } = sortRef.current;
      loadingRef.current = true;
      loadingMoreRef.current = false;
      pageRef.current = 1;
      hasMoreRef.current = false;
      setLoading(true);
      setLoadingMore(false);
      setError(null);

      try {
        const data = await listFiles(targetPath, {
          page: 1,
          pageSize: FILE_PAGE_SIZE,
          sort: field,
          order: direction,
        });

        if (
          requestId !== requestIdRef.current ||
          activePathRef.current !== targetPath
        ) {
          return;
        }

        applyPage(data, false);
      } catch (err) {
        if (
          requestId !== requestIdRef.current ||
          activePathRef.current !== targetPath
        ) {
          return;
        }

        setEntries([]);
        setTotal(0);
        setHasMore(false);
        hasMoreRef.current = false;
        setError(loadErrorMessage(err));
      } finally {
        if (requestId === requestIdRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [applyPage]
  );

  useEffect(() => {
    activePathRef.current = path;
    sortRef.current = sort;
    requestIdRef.current += 1;
    pageRef.current = 1;
    hasMoreRef.current = false;
    loadingRef.current = false;
    loadingMoreRef.current = false;
    const timer = window.setTimeout(() => {
      setEntries([]);
      setTotal(0);
      setHasMore(false);
      setError(null);
      void loadFirstPage(path);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [path, sort, loadFirstPage]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || loadingMoreRef.current || !hasMoreRef.current) {
      return;
    }

    const targetPath = activePathRef.current;
    const nextPage = pageRef.current + 1;
    const { field, direction } = sortRef.current;
    const requestId = ++requestIdRef.current;

    loadingMoreRef.current = true;
    setLoadingMore(true);

    void (async () => {
      try {
        const data = await listFiles(targetPath, {
          page: nextPage,
          pageSize: FILE_PAGE_SIZE,
          sort: field,
          order: direction,
        });

        if (
          requestId !== requestIdRef.current ||
          activePathRef.current !== targetPath
        ) {
          return;
        }

        applyPage(data, true);
      } catch (err) {
        if (
          requestId !== requestIdRef.current ||
          activePathRef.current !== targetPath
        ) {
          return;
        }

        setError(loadErrorMessage(err));
      } finally {
        if (requestId === requestIdRef.current) {
          loadingMoreRef.current = false;
          setLoadingMore(false);
        }
      }
    })();
  }, [applyPage]);

  const reload = useCallback(async () => {
    const targetPath = activePathRef.current;
    const { field, direction } = sortRef.current;
    const pagesToLoad = Math.max(1, pageRef.current);
    const requestId = ++requestIdRef.current;

    loadingRef.current = true;
    loadingMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setError(null);

    try {
      const loaded: FileEntry[] = [];
      let lastPage: ListResponse | null = null;
      let lastLoadedPage = 1;

      for (let page = 1; page <= pagesToLoad; page += 1) {
        const data = await listFiles(targetPath, {
          page,
          pageSize: FILE_PAGE_SIZE,
          sort: field,
          order: direction,
        });

        if (
          requestId !== requestIdRef.current ||
          activePathRef.current !== targetPath
        ) {
          return;
        }

        loaded.push(...data.entries);
        lastPage = data;
        lastLoadedPage = page;

        if (!data.has_more) break;
      }

      if (!lastPage) return;

      pageRef.current = lastLoadedPage;
      hasMoreRef.current = lastPage.has_more;
      setHasMore(lastPage.has_more);
      setTotal(lastPage.total);
      setEntries(uniqueEntries(loaded));
    } catch (err) {
      if (
        requestId !== requestIdRef.current ||
        activePathRef.current !== targetPath
      ) {
        return;
      }

      setError(loadErrorMessage(err));
    } finally {
      if (requestId === requestIdRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  return {
    entries,
    total,
    hasMore,
    loading,
    loadingMore,
    error,
    setError,
    reload,
    loadMore,
  };
}

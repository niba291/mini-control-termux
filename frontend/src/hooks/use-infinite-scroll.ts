"use client";

import { RefObject, useEffect, useRef } from "react";

interface UseInfiniteScrollOptions {
  rootRef: RefObject<HTMLElement | null>;
  targetRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  onLoadMore: () => void;
  rootMargin?: string;
}

export function useInfiniteScroll({
  rootRef,
  targetRef,
  enabled,
  onLoadMore,
  rootMargin = "240px 0px",
}: UseInfiniteScrollOptions) {
  const onLoadMoreRef = useRef(onLoadMore);

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    if (!enabled) return;

    const root = rootRef.current;
    const target = targetRef.current;
    if (!root || !target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreRef.current();
        }
      },
      { root, rootMargin }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [rootRef, targetRef, enabled, rootMargin]);
}

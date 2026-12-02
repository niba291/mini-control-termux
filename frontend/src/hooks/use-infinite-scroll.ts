"use client";

import { RefObject, useEffect, useRef } from "react";

interface UseInfiniteScrollOptions {
  containerRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  onLoadMore: () => void;
  threshold?: number;
  revision?: number | string;
}

export function useInfiniteScroll({
  containerRef,
  enabled,
  onLoadMore,
  threshold = 0.5,
  revision,
}: UseInfiniteScrollOptions) {
  const onLoadMoreRef = useRef(onLoadMore);

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    if (!enabled) return;

    const container = containerRef.current;
    if (!container) return;

    let frame = 0;

    const check = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const scrollable = container.scrollHeight - container.clientHeight;
        const progress = scrollable > 0 ? container.scrollTop / scrollable : 1;
        if (progress >= threshold) {
          onLoadMoreRef.current();
        }
      });
    };

    container.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    check();

    return () => {
      container.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [containerRef, enabled, threshold, revision]);
}

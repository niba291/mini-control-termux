"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

export function useFullscreen(elementRef: RefObject<HTMLElement | null>) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleChange = () => {
      setIsFullscreen(document.fullscreenElement === elementRef.current);
    };

    document.addEventListener("fullscreenchange", handleChange);
    return () => document.removeEventListener("fullscreenchange", handleChange);
  }, [elementRef]);

  const toggleFullscreen = useCallback(() => {
    const element = elementRef.current;
    if (!element) return;

    if (document.fullscreenElement === element) {
      void document.exitFullscreen().catch(() => {});
      return;
    }

    if (!element.requestFullscreen) return;
    void element.requestFullscreen().catch(() => {});
  }, [elementRef]);

  return { isFullscreen, toggleFullscreen };
}

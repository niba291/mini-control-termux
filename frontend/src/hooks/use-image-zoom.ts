"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

export function useImageZoom(path: string, enabled: boolean) {
  const [zoomState, setZoomState] = useState({ path, value: 1 });
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const imageRef = useRef<HTMLImageElement>(null);
  const imageViewportRef = useRef<HTMLDivElement>(null);

  const zoom = zoomState.path === path ? zoomState.value : 1;

  const fitImage = useCallback(() => {
    const image = imageRef.current;
    const viewport = imageViewportRef.current;
    if (!viewport) return;

    setViewportSize({
      width: viewport.clientWidth,
      height: viewport.clientHeight,
    });
    if (!image?.naturalWidth) return;

    const fit = Math.min(
      viewport.clientWidth / image.naturalWidth,
      viewport.clientHeight / image.naturalHeight,
      1
    );
    setImageSize({
      width: Math.round(image.naturalWidth * fit),
      height: Math.round(image.naturalHeight * fit),
    });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    window.addEventListener("resize", fitImage);
    return () => window.removeEventListener("resize", fitImage);
  }, [enabled, fitImage]);

  const changeZoom = useCallback(
    (value: number) => {
      setZoomState({
        path,
        value: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)),
      });
    },
    [path]
  );

  const resetZoom = useCallback(() => changeZoom(1), [changeZoom]);

  return {
    imageRef,
    imageViewportRef,
    imageSize,
    viewportSize,
    zoom,
    fitImage,
    changeZoom,
    resetZoom,
  };
}

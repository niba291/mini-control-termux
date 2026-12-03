"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { Document, Page } from "react-pdf";
import Button from "@/components/ui/button";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import "@/utils/pdf";

interface PdfViewerProps {
  fileUrl: string;
  fileName: string;
}

interface PdfState {
  fileUrl: string;
  page: number;
  pageCount: number;
  zoom: number;
  error: boolean;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2.5;
const MAX_PAGE_WIDTH = 1100;
const VIEWER_PADDING = 32;
const EXPANDED_PADDING = 16;
const SWIPE_DISTANCE = 48;

export default function PdfViewer({ fileUrl, fileName }: PdfViewerProps) {
  const [pdfState, setPdfState] = useState<PdfState>({
    fileUrl,
    page: 1,
    pageCount: 0,
    zoom: 1,
    error: false,
  });
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [pageRatio, setPageRatio] = useState(0);
  const [renderedPage, setRenderedPage] = useState({ fileUrl: "", page: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const expandedRef = useRef(false);
  const autoFitRef = useRef(true);
  const isFullscreenRef = useRef(false);
  const pageRatioRef = useRef(0);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(
    null
  );
  const state = pdfState.fileUrl === fileUrl
    ? pdfState
    : { fileUrl, page: 1, pageCount: 0, zoom: 1, error: false };

  const updateState = useCallback(
    (changes: Partial<Omit<PdfState, "fileUrl">>) => {
      setPdfState((current) => {
        const base = current.fileUrl === fileUrl
          ? current
          : { fileUrl, page: 1, pageCount: 0, zoom: 1, error: false };

        return { ...base, ...changes, fileUrl };
      });
    },
    [fileUrl]
  );

  const handleDocumentLoad = useCallback(
    ({ numPages }: { numPages: number }) => {
      setPdfState((current) =>
        current.fileUrl === fileUrl
          ? { ...current, pageCount: numPages, error: false }
          : {
              fileUrl,
              page: 1,
              pageCount: numPages,
              zoom: 1,
              error: false,
            }
      );
    },
    [fileUrl]
  );

  const changePage = useCallback(
    (delta: number) => {
      setPdfState((current) => {
        const base =
          current.fileUrl === fileUrl
            ? current
            : { fileUrl, page: 1, pageCount: 0, zoom: 1, error: false };

        if (base.pageCount < 1) return { ...base, fileUrl };

        return {
          ...base,
          fileUrl,
          page: Math.min(base.pageCount, Math.max(1, base.page + delta)),
        };
      });
    },
    [fileUrl]
  );

  const changeZoom = (zoom: number) => {
    autoFitRef.current = false;
    updateState({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) });
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }

    const touch = event.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
    };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    const elapsed = Date.now() - start.time;

    if (elapsed > 700) return;
    if (Math.abs(deltaX) < SWIPE_DISTANCE) return;
    if (Math.abs(deltaX) < Math.abs(deltaY) * 1.4) return;

    const container = containerRef.current;
    if (container && container.scrollWidth > container.clientWidth + 1) return;

    changePage(deltaX < 0 ? 1 : -1);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleTouchMove = (event: TouchEvent) => {
      const start = touchStartRef.current;
      if (!start || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;

      if (Math.abs(deltaX) < 12) return;
      if (Math.abs(deltaX) < Math.abs(deltaY)) return;
      if (container.scrollWidth > container.clientWidth + 1) return;

      if (event.cancelable) event.preventDefault();
    };

    container.addEventListener("touchmove", handleTouchMove, {
      passive: false,
    });

    return () => container.removeEventListener("touchmove", handleTouchMove);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

      const target = event.target as HTMLElement | null;
      if (
        target?.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }

      event.preventDefault();
      changePage(event.key === "ArrowLeft" ? -1 : 1);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [changePage]);

  const fitZoomForRatio = useCallback((ratio: number) => {
    const container = containerRef.current;
    if (!container || ratio <= 0) return null;

    const padding = expandedRef.current ? EXPANDED_PADDING : VIEWER_PADDING;
    const availableWidth = Math.max(1, container.clientWidth - padding);
    const availableHeight = Math.max(1, container.clientHeight - padding);
    const width = Math.max(1, Math.min(availableWidth, MAX_PAGE_WIDTH));
    const height = width * ratio;
    const zoom = Math.min(availableWidth / width, availableHeight / height);

    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
  }, []);

  const applyFit = useCallback(() => {
    if (!autoFitRef.current) return;

    const zoom = fitZoomForRatio(pageRatioRef.current);
    if (zoom === null) return;

    setPdfState((current) =>
      current.fileUrl === fileUrl && Math.abs(current.zoom - zoom) > 0.001
        ? { ...current, zoom }
        : current
    );
  }, [fileUrl, fitZoomForRatio]);

  const handlePageLoad = useCallback(
    (page: {
      pageNumber: number;
      originalWidth: number;
      originalHeight: number;
    }) => {
      if (!page.originalWidth || !page.originalHeight) return;

      const ratio = page.originalHeight / page.originalWidth;
      pageRatioRef.current = ratio;
      setPageRatio(ratio);

      if (!expandedRef.current) return;
      applyFit();
    },
    [applyFit]
  );

  const handlePageRender = useCallback(
    (page: { pageNumber: number }) => {
      setRenderedPage({ fileUrl, page: page.pageNumber });
    },
    [fileUrl]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width < 1 || height < 1) return;

      setContainerSize({ width, height });
      if (!expandedRef.current) return;
      applyFit();
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [applyFit]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const fullscreen = document.fullscreenElement === rootRef.current;
      const wasFullscreen = isFullscreenRef.current;
      isFullscreenRef.current = fullscreen;
      expandedRef.current = fullscreen;
      setIsFullscreen(fullscreen);

      if (!fullscreen) {
        if (wasFullscreen) updateState({ zoom: 1 });
        return;
      }

      setIsMaximized(false);
      autoFitRef.current = true;
      applyFit();
      requestAnimationFrame(applyFit);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, [applyFit, updateState]);

  useEffect(() => {
    const handleViewportChange = () => {
      if (!expandedRef.current) return;
      applyFit();
    };

    window.addEventListener("resize", handleViewportChange);
    window.addEventListener("orientationchange", handleViewportChange);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", handleViewportChange);

    return () => {
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("orientationchange", handleViewportChange);
      viewport?.removeEventListener("resize", handleViewportChange);
    };
  }, [applyFit]);

  useEffect(() => {
    if (!isMaximized) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      expandedRef.current = false;
      setIsMaximized(false);
      updateState({ zoom: 1 });
    };

    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [isMaximized, updateState]);

  const resetZoom = () => {
    if (expanded) {
      autoFitRef.current = true;
      applyFit();
      return;
    }

    changeZoom(1);
  };

  const toggleFullscreen = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;

    const restore = () => {
      expandedRef.current = false;
      setIsMaximized(false);
      updateState({ zoom: 1 });
    };

    if (document.fullscreenElement === root) {
      void document.exitFullscreen().catch(() => {});
      return;
    }

    if (isMaximized) {
      restore();
      return;
    }

    const maximize = () => {
      expandedRef.current = true;
      autoFitRef.current = true;
      setIsMaximized(true);
      applyFit();
    };

    const request = root.requestFullscreen?.bind(root);
    if (!request) {
      maximize();
      return;
    }

    void request().catch(maximize);
  }, [applyFit, isMaximized, updateState]);

  const expanded = isFullscreen || isMaximized;
  const padding = expanded ? EXPANDED_PADDING : VIEWER_PADDING;
  const measured = containerSize.width > 0 && containerSize.height > 0;
  const pageWidth = Math.max(
    1,
    Math.min(containerSize.width - padding, MAX_PAGE_WIDTH)
  );
  const pageReady =
    renderedPage.fileUrl === fileUrl && renderedPage.page === state.page;

  return (
    <div
      ref={rootRef}
      className={cn(
        "flex min-h-0 flex-col bg-black",
        isMaximized
          ? "fixed inset-x-0 top-0 z-50 h-dvh w-full"
          : "h-full w-full"
      )}
    >
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-white/10 px-3 py-2 text-white">
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => changePage(-1)}
          disabled={state.page <= 1 || state.pageCount === 0}
          aria-label={TEXT.media.pdfPreviousPage}
          title={TEXT.media.pdfPreviousPage}
        >
          ‹
        </Button>
        <span className="min-w-24 text-center font-mono text-xs">
          {TEXT.media.pdfPage} {state.page} {TEXT.media.pdfOf} {state.pageCount || "—"}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => changePage(1)}
          disabled={state.pageCount === 0 || state.page >= state.pageCount}
          aria-label={TEXT.media.pdfNextPage}
          title={TEXT.media.pdfNextPage}
        >
          ›
        </Button>
        <span className="mx-1 h-5 border-l border-white/20" />
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => changeZoom(state.zoom - 0.25)}
          disabled={state.zoom <= MIN_ZOOM}
          aria-label={TEXT.media.zoomOut}
          title={TEXT.media.zoomOut}
        >
          −
        </Button>
        <span className="min-w-10 text-center font-mono text-xs">
          {Math.round(state.zoom * 100)}%
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => changeZoom(state.zoom + 0.25)}
          disabled={state.zoom >= MAX_ZOOM}
          aria-label={TEXT.media.zoomIn}
          title={TEXT.media.zoomIn}
        >
          +
        </Button>
        <Button
          variant="link"
          size="xs"
          className="text-white hover:text-white/80"
          onClick={resetZoom}
          disabled={!expanded && state.zoom === 1}
        >
          {TEXT.media.resetZoom}
        </Button>
        <span className="mx-1 h-5 border-l border-white/20" />
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={toggleFullscreen}
          aria-label={
            expanded
              ? TEXT.media.pdfExitFullscreen
              : TEXT.media.pdfFullscreen
          }
          title={
            expanded
              ? TEXT.media.pdfExitFullscreen
              : TEXT.media.pdfFullscreen
          }
        >
          {expanded ? "⤡" : "⛶"}
        </Button>
      </div>

      <div
        ref={containerRef}
        className={cn(
          "flex min-h-0 flex-1 overflow-auto overscroll-x-contain",
          expanded ? "p-2" : "p-4"
        )}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {state.error ? (
          <div className="m-auto text-sm text-white/75" role="alert">
            {TEXT.media.pdfLoadError}
          </div>
        ) : !measured ? (
          <div className="m-auto text-sm text-white/75">
            {TEXT.media.pdfLoading}
          </div>
        ) : (
          <div className="m-auto">
            <Document
              key={fileUrl}
              file={fileUrl}
              loading={
                <div className="m-auto text-sm text-white/75">
                  {TEXT.media.pdfLoading}
                </div>
              }
              error={
                <div className="m-auto text-sm text-white/75" role="alert">
                  {TEXT.media.pdfLoadError}
                </div>
              }
              onLoadSuccess={handleDocumentLoad}
              onLoadError={() => updateState({ error: true })}
              suspense={false}
            >
              <div
                className="relative m-auto flex items-center justify-center"
                style={
                  pageRatio > 0
                    ? {
                        width: pageWidth * state.zoom,
                        height: pageWidth * state.zoom * pageRatio,
                      }
                    : undefined
                }
              >
                <Page
                  pageNumber={state.page}
                  width={pageWidth}
                  scale={state.zoom}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  onLoadSuccess={handlePageLoad}
                  onRenderSuccess={handlePageRender}
                  loading={null}
                  suspense={false}
                  canvasBackground="#ffffff"
                  aria-label={`${fileName}, ${TEXT.media.pdfPage} ${state.page}`}
                />
                {!pageReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm text-white/75">
                    {TEXT.media.pdfLoading}
                  </div>
                )}
              </div>
            </Document>
          </div>
        )}
      </div>
    </div>
  );
}

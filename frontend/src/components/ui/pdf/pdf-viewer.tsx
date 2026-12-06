"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page } from "react-pdf";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { useSwipeNavigation } from "@/hooks/use-swipe-navigation";
import { useSettings } from "@/hooks/use-settings";
import PdfThumbnailList from "@/components/ui/pdf/pdf-thumbnail";
import PdfToolbar from "@/components/ui/pdf/pdf-toolbar";
import {
  EXPANDED_PADDING,
  MAX_PAGE_WIDTH,
  MAX_ZOOM,
  MIN_ZOOM,
  VIEWER_PADDING,
} from "@/components/ui/pdf/pdf-constants";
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
}

interface PdfDocument {
  numPages: number;
  getPage: (pageNumber: number) => Promise<unknown>;
}

function resolvePage(
  current: PdfState,
  fileUrl: string,
  resolve: (page: number) => number
): PdfState {
  const base =
    current.fileUrl === fileUrl
      ? current
      : { fileUrl, page: 1, pageCount: 0, zoom: 1 };

  if (base.pageCount < 1) {
    return base === current ? current : { ...base, fileUrl };
  }

  const page = Math.min(base.pageCount, Math.max(1, resolve(base.page)));
  if (base === current && page === current.page) return current;

  return {
    ...base,
    fileUrl,
    page,
  };
}

export default function PdfViewer({ fileUrl, fileName }: PdfViewerProps) {
  const { settings, shortcuts } = useSettings();
  const [pdfState, setPdfState] = useState<PdfState>({
    fileUrl,
    page: 1,
    pageCount: 0,
    zoom: 1,
  });
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [ratioState, setRatioState] = useState({
    fileUrl: "",
    page: 0,
    ratio: 0,
  });
  const [ratioCache, setRatioCache] = useState<Record<string, number>>({});
  const [renderedPage, setRenderedPage] = useState({ fileUrl: "", page: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const expandedRef = useRef(false);
  const autoFitRef = useRef(true);
  const isFullscreenRef = useRef(false);
  const pageRatioRef = useRef(0);
  const pdfRef = useRef<{ fileUrl: string; document: PdfDocument } | null>(
    null
  );
  const state = pdfState.fileUrl === fileUrl
    ? pdfState
    : { fileUrl, page: 1, pageCount: 0, zoom: 1 };
  const expanded = isFullscreen || isMaximized;
  const cachedRatio = ratioCache[`${fileUrl}:${state.page}`];
  const pageRatio =
    cachedRatio ??
    (ratioState.fileUrl === fileUrl ? ratioState.ratio : 0);

  const updateState = useCallback(
    (changes: Partial<Omit<PdfState, "fileUrl">>) => {
      setPdfState((current) => {
        const base = current.fileUrl === fileUrl
          ? current
          : { fileUrl, page: 1, pageCount: 0, zoom: 1 };

        return { ...base, ...changes, fileUrl };
      });
    },
    [fileUrl]
  );

  const handleDocumentLoad = useCallback(
    (document: PdfDocument) => {
      pdfRef.current = { fileUrl, document };
      setPdfState((current) =>
        current.fileUrl === fileUrl
          ? { ...current, pageCount: document.numPages }
          : {
              fileUrl,
              page: 1,
              pageCount: document.numPages,
              zoom: 1,
            }
      );
    },
    [fileUrl]
  );

  useEffect(() => {
    const cached = pdfRef.current;
    if (!cached || cached.fileUrl !== fileUrl || state.pageCount < 1) return;

    for (const page of [state.page - 1, state.page + 1]) {
      if (page < 1 || page > state.pageCount) continue;
      void cached.document.getPage(page).catch(() => {});
    }
  }, [fileUrl, state.page, state.pageCount]);

  const changePage = useCallback(
    (delta: number) => {
      setPdfState((current) =>
        resolvePage(current, fileUrl, (page) => page + delta)
      );
    },
    [fileUrl]
  );

  const goToPage = useCallback(
    (page: number) => {
      setPdfState((current) => resolvePage(current, fileUrl, () => page));
    },
    [fileUrl]
  );

  const changeZoom = (zoom: number) => {
    autoFitRef.current = false;
    updateState({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) });
  };

  const isContainerScrollable = () => {
    const container = containerRef.current;
    return !!container && container.scrollWidth > container.clientWidth + 1;
  };

  const { handleTouchStart, handleTouchEnd } = useSwipeNavigation({
    enabled: state.pageCount > 0,
    keyboardEnabled: settings.keyboardNavigation,
    touchEnabled: settings.swipeNavigation,
    previousKey: shortcuts["media:previous"] ?? "ArrowLeft",
    nextKey: shortcuts["media:next"] ?? "ArrowRight",
    onPrevious: () => changePage(-1),
    onNext: () => changePage(1),
    touchMoveTargetRef: containerRef,
    canSwipe: () => !isContainerScrollable(),
  });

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
      const ratioKey = `${fileUrl}:${page.pageNumber}`;
      setRatioCache((current) =>
        current[ratioKey] === ratio
          ? current
          : { ...current, [ratioKey]: ratio }
      );
      pageRatioRef.current = ratio;
      setRatioState((current) =>
        current.fileUrl === fileUrl &&
        current.page === page.pageNumber &&
        current.ratio === ratio
          ? current
          : { fileUrl, page: page.pageNumber, ratio }
      );

      if (!expandedRef.current) return;
      applyFit();
    },
    [applyFit, fileUrl]
  );

  const handlePageRender = useCallback(
    (page: { pageNumber: number }) => {
      setRenderedPage((current) =>
        current.fileUrl === fileUrl && current.page === page.pageNumber
          ? current
          : { fileUrl, page: page.pageNumber }
      );
    },
    [fileUrl]
  );

  useEffect(() => {
    if (state.pageCount < 1) return;

    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width < 1 || height < 1) return;

      setContainerSize((current) =>
        current.width === width && current.height === height
          ? current
          : { width, height }
      );
      if (!expandedRef.current) return;
      applyFit();
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [applyFit, state.pageCount]);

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
      if (event.key !== (shortcuts["close"] ?? "Escape")) return;
      event.preventDefault();
      event.stopPropagation();
      expandedRef.current = false;
      setIsMaximized(false);
      updateState({ zoom: 1 });
    };

    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [isMaximized, updateState, shortcuts]);

  useEffect(() => {
    if (!isMaximized) return;

    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousOverscroll = body.style.overscrollBehavior;

    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";

    return () => {
      body.style.overflow = previousOverflow;
      body.style.overscrollBehavior = previousOverscroll;
    };
  }, [isMaximized]);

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
      <PdfToolbar
        page={state.page}
        pageCount={state.pageCount}
        zoom={state.zoom}
        expanded={expanded}
        onPrevious={() => changePage(-1)}
        onNext={() => changePage(1)}
        onZoomOut={() => changeZoom(state.zoom - 0.25)}
        onZoomIn={() => changeZoom(state.zoom + 0.25)}
        onResetZoom={resetZoom}
        onToggleFullscreen={toggleFullscreen}
      />

      <Document
        key={fileUrl}
        file={fileUrl}
        className="flex min-h-0 flex-1 flex-col md:flex-row justify-center"
        loading={
          <div className="flex h-full text-white">
            <span className="w-full text-center m-auto">
              {TEXT.media.pdfLoading}
            </span>
          </div>
        }
        error={
          <div
            className="flex flex-1 h-full items-center justify-center text-sm text-white/75"
            role="alert"
          >
            {TEXT.media.pdfLoadError}
          </div>
        }
        onLoadSuccess={handleDocumentLoad}
        suspense={false}
      >
        <div
          ref={containerRef}
          className={cn(
            "order-1 flex min-h-0 flex-1 overflow-auto overscroll-x-contain md:order-2",
            expanded ? "p-2" : "p-4"
          )}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {!measured ? (
            <div className="m-auto text-sm text-white/75">
              {TEXT.media.pdfLoading}
            </div>
          ) : (
            <div className="m-auto">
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
            </div>
          )}
        </div>

        <PdfThumbnailList
          pageCount={state.pageCount}
          currentPage={state.page}
          onSelect={goToPage}
        />
      </Document>
    </div>
  );
}

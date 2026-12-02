"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page } from "react-pdf";
import Button from "@/components/ui/button";
import { TEXT } from "@/config/texts";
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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const state = pdfState.fileUrl === fileUrl
    ? pdfState
    : { fileUrl, page: 1, pageCount: 0, zoom: 1, error: false };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      setContainerSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === rootRef.current);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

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

  const changePage = (page: number) => {
    updateState({ page: Math.min(state.pageCount, Math.max(1, page)) });
  };

  const changeZoom = (zoom: number) => {
    updateState({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) });
  };

  const handlePageLoad = useCallback(
    (page: { originalWidth: number; originalHeight: number }) => {
      if (!page.originalWidth || !page.originalHeight) return;
      setPageRatio(page.originalHeight / page.originalWidth);
    },
    []
  );

  const fitToScreen = () => {
    const container = containerRef.current;
    if (!container || !pageRatio) return;

    const availableWidth = Math.max(1, container.clientWidth - 32);
    const availableHeight = Math.max(1, container.clientHeight - 32);
    const width = Math.max(240, Math.min(availableWidth, 1100));
    const height = width * pageRatio;
    const zoom = Math.min(
      availableWidth / width,
      availableHeight / height
    );

    changeZoom(zoom);
  };

  const toggleFullscreen = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;

    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : root.requestFullscreen();

    void action.catch(() => {});
  }, []);

  const pageWidth = Math.max(240, Math.min(containerSize.width - 32, 1100));

  return (
    <div
      ref={rootRef}
      className="flex h-full w-full min-h-0 flex-col bg-black"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-white/10 px-3 py-2 text-white">
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => changePage(state.page - 1)}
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
          onClick={() => changePage(state.page + 1)}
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
          onClick={() => changeZoom(1)}
          disabled={state.zoom === 1}
        >
          {TEXT.media.resetZoom}
        </Button>
        <span className="mx-1 h-5 border-l border-white/20" />
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={fitToScreen}
          disabled={!pageRatio}
          aria-label={TEXT.media.pdfFitScreen}
          title={TEXT.media.pdfFitScreen}
        >
          ⤢
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={toggleFullscreen}
          aria-label={
            isFullscreen
              ? TEXT.media.pdfExitFullscreen
              : TEXT.media.pdfFullscreen
          }
          title={
            isFullscreen
              ? TEXT.media.pdfExitFullscreen
              : TEXT.media.pdfFullscreen
          }
        >
          {isFullscreen ? "⤡" : "⛶"}
        </Button>
      </div>

      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 justify-center overflow-auto p-4"
      >
        {state.error ? (
          <div className="m-auto text-sm text-white/75" role="alert">
            {TEXT.media.pdfLoadError}
          </div>
        ) : (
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
          >
            <Page
              pageNumber={state.page}
              width={pageWidth}
              scale={state.zoom}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              onLoadSuccess={handlePageLoad}
              loading={
                <div className="py-10 text-center text-sm text-white/75">
                  {TEXT.media.pdfLoading}
                </div>
              }
              canvasBackground="#ffffff"
              aria-label={`${fileName}, ${TEXT.media.pdfPage} ${state.page}`}
            />
          </Document>
        )}
      </div>
    </div>
  );
}
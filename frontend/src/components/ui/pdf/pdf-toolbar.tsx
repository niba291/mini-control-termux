"use client";

import { Button } from "@/components/ui/buttons";
import { TEXT } from "@/config/texts";
import { MAX_ZOOM, MIN_ZOOM } from "@/components/ui/pdf/pdf-constants";

interface PdfToolbarProps {
  page: number;
  pageCount: number;
  zoom: number;
  expanded: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onResetZoom: () => void;
  onToggleFullscreen: () => void;
}

export default function PdfToolbar({
  page,
  pageCount,
  zoom,
  expanded,
  onPrevious,
  onNext,
  onZoomOut,
  onZoomIn,
  onResetZoom,
  onToggleFullscreen,
}: PdfToolbarProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 border-b border-white/10 px-3 py-2 text-white">
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={onPrevious}
        disabled={page <= 1 || pageCount === 0}
        aria-label={TEXT.media.pdfPreviousPage}
        title={TEXT.media.pdfPreviousPage}
      >
        ‹
      </Button>
      <span className="min-w-24 text-center font-mono text-xs">
        {TEXT.media.pdfPage} {page} {TEXT.media.pdfOf} {pageCount || "—"}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={onNext}
        disabled={pageCount === 0 || page >= pageCount}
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
        onClick={onZoomOut}
        disabled={zoom <= MIN_ZOOM}
        aria-label={TEXT.media.zoomOut}
        title={TEXT.media.zoomOut}
      >
        −
      </Button>
      <span className="min-w-10 text-center font-mono text-xs">
        {Math.round(zoom * 100)}%
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={onZoomIn}
        disabled={zoom >= MAX_ZOOM}
        aria-label={TEXT.media.zoomIn}
        title={TEXT.media.zoomIn}
      >
        +
      </Button>
      <Button
        variant="link"
        size="xs"
        className="text-white hover:text-white/80"
        onClick={onResetZoom}
        disabled={!expanded && zoom === 1}
      >
        {TEXT.media.resetZoom}
      </Button>
      <span className="mx-1 h-5 border-l border-white/20" />
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={onToggleFullscreen}
        aria-label={
          expanded ? TEXT.media.pdfExitFullscreen : TEXT.media.pdfFullscreen
        }
        title={
          expanded ? TEXT.media.pdfExitFullscreen : TEXT.media.pdfFullscreen
        }
      >
        {expanded ? "⤡" : "⛶"}
      </Button>
    </div>
  );
}

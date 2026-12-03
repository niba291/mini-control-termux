"use client";

import dynamic from "next/dynamic";
import {
  useEffect,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { downloadFile, FileEntry } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import { TEXT } from "@/config/texts";
import Button from "@/components/ui/button";
import ViewerPanel from "@/components/ui/viewer-panel";

const SWIPE_DISTANCE = 48;
const VIDEO_CONTROLS_HEIGHT = 56;

const PdfViewer = dynamic(() => import("@/components/ui/pdf-viewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-white">
      {TEXT.media.pdfLoading}
    </div>
  ),
});

interface MediaViewerProps {
  entry: { name: string; path: string };
  entries: FileEntry[];
  onNavigate: (entry: FileEntry) => void;
  onClose: () => void;
}

export default function MediaViewer({
  entry,
  entries,
  onNavigate,
  onClose,
}: MediaViewerProps) {
  const type = getMediaType(entry.name);
  const [zoomState, setZoomState] = useState({ path: entry.path, value: 1 });
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const imageRef = useRef<HTMLImageElement>(null);
  const imageViewportRef = useRef<HTMLDivElement>(null);
  const mediaRootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const touchStartRef = useRef<{
    x: number;
    y: number;
    time: number;
    blocked: boolean;
  } | null>(null);
  const zoom = zoomState.path === entry.path ? zoomState.value : 1;
  const mediaIndex = entries.findIndex((media) => media.path === entry.path);
  const previousEntry = mediaIndex > 0 ? entries[mediaIndex - 1] : null;
  const nextEntry = mediaIndex >= 0 ? entries[mediaIndex + 1] : null;
  const canNavigate = type === "image" || type === "video" || type === "audio";
  const contentUrl = `/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  const fitImage = () => {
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
  };

  useEffect(() => {
    if (type !== "image") return;
    window.addEventListener("resize", fitImage);
    return () => window.removeEventListener("resize", fitImage);
  }, [entry.path, type]);

  const changeZoom = (value: number) => {
    setZoomState({ path: entry.path, value: Math.min(4, Math.max(1, value)) });
  };

  const isInControlsArea = (touch: { clientX: number; clientY: number }) => {
    if (type === "video") {
      const video = videoRef.current;
      if (!video) return false;

      const rect = video.getBoundingClientRect();
      return (
        touch.clientX >= rect.left &&
        touch.clientX <= rect.right &&
        touch.clientY >= rect.bottom - VIDEO_CONTROLS_HEIGHT &&
        touch.clientY <= rect.bottom
      );
    }

    if (type === "audio") {
      const audio = audioRef.current;
      if (!audio) return false;

      const rect = audio.getBoundingClientRect();
      return (
        touch.clientX >= rect.left &&
        touch.clientX <= rect.right &&
        touch.clientY >= rect.top &&
        touch.clientY <= rect.bottom
      );
    }

    return false;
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
      blocked: isInControlsArea(touch),
    };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || start.blocked) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;

    if (Date.now() - start.time > 700) return;
    if (Math.abs(deltaX) < SWIPE_DISTANCE) return;
    if (Math.abs(deltaX) < Math.abs(deltaY) * 1.4) return;

    if (type === "image") {
      const viewport = imageViewportRef.current;
      if (viewport && viewport.scrollWidth > viewport.clientWidth + 1) {
        return;
      }
    }

    const target = deltaX < 0 ? nextEntry : previousEntry;
    if (target) onNavigate(target);
  };

  useEffect(() => {
    const root = mediaRootRef.current;
    if (!root) return;

    const handleTouchMove = (event: TouchEvent) => {
      const start = touchStartRef.current;
      if (!start || start.blocked || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;

      if (Math.abs(deltaX) < 12) return;
      if (Math.abs(deltaX) < Math.abs(deltaY)) return;

      if (type === "image") {
        const viewport = imageViewportRef.current;
        if (viewport && viewport.scrollWidth > viewport.clientWidth + 1) {
          return;
        }
      }

      if (event.cancelable) event.preventDefault();
    };

    root.addEventListener("touchmove", handleTouchMove, {
      passive: false,
    });

    return () => root.removeEventListener("touchmove", handleTouchMove);
  }, [type, entry.path]);

  useEffect(() => {
    if (!canNavigate) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable='true'], video, audio"
        )
      ) {
        return;
      }

      const next = event.key === "ArrowLeft" ? previousEntry : nextEntry;
      if (!next) return;

      event.preventDefault();
      onNavigate(next);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canNavigate, nextEntry, previousEntry, onNavigate]);

  return (
    <ViewerPanel
      title={entry.name}
      path={entry.path}
      icon={
        type === "video"
          ? "🎬"
          : type === "audio"
            ? "🎵"
            : type === "pdf"
              ? "📕"
              : "🖼️"
      }
      className="border-0 rounded-none bg-transparent shadow-none"
      headerClassName="bg-transparent"
      footerClassName="bg-transparent"
      actions={
        <Button variant="ghost" size="xs" onClick={onClose}>
          {TEXT.common.close}
        </Button>
      }
      bodyClassName="relative bg-black overflow-hidden"
      footer={
        <>
          <span className="font-mono text-muted capitalize">{type}</span>
          <div className="flex items-center gap-3">
            {type === "image" && (
              <div className="mr-2 flex items-center gap-1" role="group" aria-label={TEXT.media.zoom}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => changeZoom(zoom - 0.25)}
                  disabled={zoom <= 1}
                  aria-label={TEXT.media.zoomOut}
                  title={TEXT.media.zoomOut}
                >
                  −
                </Button>
                <span className="min-w-10 text-center font-mono text-muted">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => changeZoom(zoom + 0.25)}
                  disabled={zoom >= 4}
                  aria-label={TEXT.media.zoomIn}
                  title={TEXT.media.zoomIn}
                >
                  +
                </Button>
                <Button
                  variant="link"
                  size="xs"
                  onClick={() => changeZoom(1)}
                  disabled={zoom === 1}
                  aria-label={TEXT.media.resetZoom}
                  title={TEXT.media.resetZoom}
                >
                  {TEXT.media.resetZoom}
                </Button>
              </div>
            )}
            <Button
              variant="link"
              size="xs"
              onClick={() => window.open(contentUrl, "_blank")}
            >
              {TEXT.media.openNewTab}
            </Button>
            <Button
              variant="link"
              size="xs"
              onClick={() => downloadFile(entry.path, entry.name)}
            >
              ⬇ {TEXT.common.download}
            </Button>
          </div>
        </>
      }
    >
      <div
        ref={mediaRootRef}
        className="relative flex h-full w-full items-center justify-center"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {type === "image" ? (
          <div
            ref={imageViewportRef}
            className="h-full w-full overflow-auto"
          >
            <div
              className="flex items-center justify-center"
              style={{
                width: Math.max(viewportSize.width, imageSize.width * zoom),
                height: Math.max(viewportSize.height, imageSize.height * zoom),
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={entry.path}
                ref={imageRef}
                src={contentUrl}
                alt={entry.name}
                className="block max-w-none max-h-none object-contain"
                style={{
                  width: imageSize.width ? imageSize.width * zoom : undefined,
                  height: imageSize.height ? imageSize.height * zoom : undefined,
                }}
                onLoad={fitImage}
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            </div>
          </div>
        ) : type === "audio" ? (
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={contentUrl}
            className="w-full max-w-xl"
          />
        ) : type === "pdf" ? (
          <PdfViewer fileUrl={contentUrl} fileName={entry.name} />
        ) : (
          <video
            ref={videoRef}
            key={entry.path}
            controls
            preload="metadata"
            src={contentUrl}
            className="max-w-full max-h-full text-primary-foreground"
          />
        )}

        {canNavigate && entries.length > 1 && (
          <div className="hidden md:block">
            <Button
              variant="ghost"
              size="icon"
              className="absolute left-3 top-1/2 -translate-y-1/2 bg-black/50 text-white hover:bg-black/70 hover:text-white disabled:opacity-30"
              onClick={() => previousEntry && onNavigate(previousEntry)}
              disabled={!previousEntry}
              aria-label={TEXT.media.previous}
              title={TEXT.media.previous}
            >
              ‹
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-black/50 text-white hover:bg-black/70 hover:text-white disabled:opacity-30"
              onClick={() => nextEntry && onNavigate(nextEntry)}
              disabled={!nextEntry}
              aria-label={TEXT.media.next}
              title={TEXT.media.next}
            >
              ›
            </Button>
          </div>
        )}
      </div>
    </ViewerPanel>
  );
}

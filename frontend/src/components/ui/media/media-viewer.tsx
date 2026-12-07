"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { downloadFile, FileEntry } from "@/utils/api";
import { getFileIcon, getMediaType } from "@/utils/media";
import { TEXT } from "@/config/texts";
import { matchesShortcut } from "@/config/shortcuts";
import { useFullscreen } from "@/hooks/use-fullscreen";
import { useImageZoom } from "@/hooks/use-image-zoom";
import { useSwipeNavigation } from "@/hooks/use-swipe-navigation";
import { useSettings } from "@/hooks/use-settings";
import { Button } from "@/components/ui/buttons";
import { ViewerPanel } from "@/components/ui/overlays";
import MediaAudio from "@/components/ui/media/media-audio";
import MediaImage from "@/components/ui/media/media-image";
import MediaVideo from "@/components/ui/media/media-video";

const VIDEO_CONTROLS_HEIGHT = 56;
const PLAYBACK_SEEK_STEP = 5;
const KEYBOARD_IGNORE =
  "input, textarea, select, [contenteditable='true'], video, audio";

const PdfViewer = dynamic(() => import("@/components/ui/pdf/pdf-viewer"), {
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
  const {
    imageRef,
    imageViewportRef,
    imageSize,
    viewportSize,
    zoom,
    fitImage,
    changeZoom,
    resetZoom,
  } = useImageZoom(entry.path, type === "image");
  const mediaRootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { isFullscreen, toggleFullscreen } = useFullscreen(mediaRootRef);
  const [loopMedia, setLoopMedia] = useState(false);
  const [shuffle, setShuffle] = useState(false);

  const mediaIndex = entries.findIndex((media) => media.path === entry.path);
  const previousEntry = mediaIndex > 0 ? entries[mediaIndex - 1] : null;
  const nextEntry = mediaIndex >= 0 ? entries[mediaIndex + 1] : null;
  const isPlayable = type === "video" || type === "audio";
  const nextPlayableEntry =
    mediaIndex >= 0
      ? entries
          .slice(mediaIndex + 1)
          .find((item) => getMediaType(item.name) === type) ?? null
      : null;
  const shuffleCandidates = isPlayable
    ? entries.filter(
        (item) =>
          item.path !== entry.path && getMediaType(item.name) === type
      )
    : [];
  const canNavigate = type === "image" || isPlayable;
  const canFullscreen = canNavigate;
  const contentUrl = `/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  const pickRandomEntry = () => {
    if (!shuffleCandidates.length) return null;
    return shuffleCandidates[
      Math.floor(Math.random() * shuffleCandidates.length)
    ];
  };

  const goNext = () => {
    if (shuffle && isPlayable) {
      const random = pickRandomEntry();
      if (random) onNavigate(random);
      return;
    }
    if (nextEntry) onNavigate(nextEntry);
  };

  const canGoNext =
    shuffle && isPlayable ? shuffleCandidates.length > 0 : !!nextEntry;

  const handleMediaEnded = () => {
    if (loopMedia) return;
    if (shuffle && isPlayable) {
      const random = pickRandomEntry();
      if (random) onNavigate(random);
      return;
    }
    if (nextPlayableEntry) onNavigate(nextPlayableEntry);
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

  const isImageScrollable = () => {
    const viewport = imageViewportRef.current;
    return !!viewport && viewport.scrollWidth > viewport.clientWidth + 1;
  };

  const { settings, shortcuts } = useSettings();
  const fullscreenKey = shortcuts["media:fullscreen"] ?? "f";
  const rewindKey = shortcuts["video:rewind"] ?? "j";
  const forwardKey = shortcuts["video:forward"] ?? "l";
  const { handleTouchStart, handleTouchEnd } = useSwipeNavigation({
    enabled: canNavigate,
    keyboardEnabled: settings.keyboardNavigation,
    touchEnabled: settings.swipeNavigation,
    previousKey: shortcuts["media:previous"] ?? "ArrowLeft",
    nextKey: shortcuts["media:next"] ?? "ArrowRight",
    onPrevious: () => previousEntry && onNavigate(previousEntry),
    onNext: goNext,
    touchMoveTargetRef: mediaRootRef,
    isTouchBlocked: isInControlsArea,
    canSwipe: () => type !== "image" || !isImageScrollable(),
    canGoPrevious: !!previousEntry,
    canGoNext,
    keyboardIgnoreSelector: KEYBOARD_IGNORE,
  });

  useEffect(() => {
    if (!settings.keyboardNavigation) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest(KEYBOARD_IGNORE)) return;

      if (canFullscreen && matchesShortcut(event, fullscreenKey)) {
        event.preventDefault();
        toggleFullscreen();
        return;
      }

      if (!isPlayable) return;

      const delta = matchesShortcut(event, rewindKey)
        ? -PLAYBACK_SEEK_STEP
        : matchesShortcut(event, forwardKey)
          ? PLAYBACK_SEEK_STEP
          : 0;
      if (!delta) return;

      const media = type === "audio" ? audioRef.current : videoRef.current;
      if (!media) return;

      event.preventDefault();
      const duration = Number.isFinite(media.duration) ? media.duration : 0;
      const nextTime = media.currentTime + delta;
      media.currentTime = Math.max(
        0,
        duration ? Math.min(duration, nextTime) : nextTime
      );
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    settings.keyboardNavigation,
    canFullscreen,
    fullscreenKey,
    toggleFullscreen,
    isPlayable,
    type,
    rewindKey,
    forwardKey,
  ]);

  return (
    <ViewerPanel
      title={entry.name}
      path={entry.path}
      icon={getFileIcon(entry.name, false)}
      className="border-0 rounded-none bg-transparent shadow-none"
      headerClassName="bg-transparent"
      footerClassName="bg-transparent flex-wrap gap-y-1"
      actions={
        <Button variant="ghost" size="xs" onClick={onClose}>
          {TEXT.common.close}
        </Button>
      }
      bodyClassName="relative bg-black overflow-hidden"
      footer={
        <>
          <span className="hidden font-mono text-muted capitalize sm:inline">
            {type}
          </span>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
            {type === "image" && (
              <div
                className="mr-0 flex items-center gap-1 sm:mr-2"
                role="group"
                aria-label={TEXT.media.zoom}
              >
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
                  onClick={resetZoom}
                  disabled={zoom === 1}
                  aria-label={TEXT.media.resetZoom}
                  title={TEXT.media.resetZoom}
                >
                  <span className="hidden sm:inline">
                    {TEXT.media.resetZoom}
                  </span>
                  <span className="sm:hidden" aria-hidden="true">
                    ↺
                  </span>
                </Button>
              </div>
            )}
            {type === "image" && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={toggleFullscreen}
                active={isFullscreen}
                aria-label={
                  isFullscreen
                    ? TEXT.media.exitFullscreen
                    : TEXT.media.fullscreen
                }
                title={
                  isFullscreen
                    ? TEXT.media.exitFullscreen
                    : TEXT.media.fullscreen
                }
              >
                ⛶
              </Button>
            )}
            {isPlayable && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setLoopMedia((value) => !value)}
                active={loopMedia}
                aria-pressed={loopMedia}
                aria-label={TEXT.media.loop}
                title={TEXT.media.loop}
              >
                🔁 <span className="hidden sm:inline">{TEXT.media.loop}</span>
              </Button>
            )}
            {isPlayable && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setShuffle((value) => !value)}
                active={shuffle}
                aria-pressed={shuffle}
                aria-label={TEXT.media.shuffle}
                title={TEXT.media.shuffle}
              >
                🔀 <span className="hidden sm:inline">{TEXT.media.shuffle}</span>
              </Button>
            )}
            <Button
              variant="link"
              size="xs"
              onClick={() => window.open(contentUrl, "_blank")}
              aria-label={TEXT.media.openNewTab}
              title={TEXT.media.openNewTab}
            >
              <span className="hidden sm:inline">{TEXT.media.openNewTab}</span>
              <span className="sm:hidden" aria-hidden="true">
                ↗
              </span>
            </Button>
            <Button
              variant="link"
              size="xs"
              onClick={() => downloadFile(entry.path, entry.name)}
              aria-label={TEXT.common.download}
              title={TEXT.common.download}
            >
              <span className="hidden sm:inline">
                ⬇ {TEXT.common.download}
              </span>
              <span className="sm:hidden" aria-hidden="true">
                ⬇
              </span>
            </Button>
          </div>
        </>
      }
    >
      <div
        ref={mediaRootRef}
        className="relative flex h-full w-full items-center justify-center bg-black"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {type === "image" ? (
          <MediaImage
            src={contentUrl}
            alt={entry.name}
            zoom={zoom}
            imageRef={imageRef}
            viewportRef={imageViewportRef}
            imageSize={imageSize}
            viewportSize={viewportSize}
            onLoad={fitImage}
          />
        ) : type === "audio" ? (
          <MediaAudio
            src={contentUrl}
            audioRef={audioRef}
            loop={loopMedia}
            onEnded={handleMediaEnded}
          />
        ) : type === "pdf" ? (
          <PdfViewer fileUrl={contentUrl} fileName={entry.name} />
        ) : (
          <MediaVideo
            src={contentUrl}
            videoRef={videoRef}
            loop={loopMedia}
            onEnded={handleMediaEnded}
          />
        )}

        {canNavigate && entries.length > 1 && (
          <div className="hidden md:block">
            <Button
              variant="ghost"
              size="icon"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-white hover:bg-transparent disabled:opacity-30"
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
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white hover:bg-transparent disabled:opacity-30"
              onClick={goNext}
              disabled={!canGoNext}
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

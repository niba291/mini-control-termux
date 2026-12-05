"use client";

import { FileEntry } from "@/utils/api";
import { getFileIcon, getMediaType } from "@/utils/media";
import { useMediaThumbnail } from "@/hooks/use-media-thumbnail";

interface MediaThumbnailProps {
  entry: FileEntry;
  size?: "list" | "grid";
}

function getContentUrl(path: string) {
  const url = new URL(`/api/files/content`, window.location.origin);
  url.searchParams.set("path", path);
  return url.toString();
}

export default function MediaThumbnail({
  entry,
  size = "list",
}: MediaThumbnailProps) {
  const type = entry.is_dir ? "none" : getMediaType(entry.name);
  const contentUrl = getContentUrl(entry.path);
  const { containerRef, isMedia, source, showThumbnail, handleImageError } =
    useMediaThumbnail({ type, contentUrl });

  const icon = (
    <span className="text-lg leading-none select-none">
      {getFileIcon(entry.name, entry.is_dir)}
    </span>
  );

  if (!isMedia) {
    return (
      <span
        className={
          size === "grid"
            ? "flex h-28 w-full shrink-0 items-center justify-center text-5xl leading-none select-none"
            : "text-lg leading-none select-none shrink-0"
        }
      >
        {getFileIcon(entry.name, entry.is_dir)}
      </span>
    );
  }

  return (
    <span
      ref={containerRef}
      className={
        size === "grid"
          ? "relative flex aspect-4/3 w-full shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-active"
          : "relative flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-active"
      }
    >
      {showThumbnail && source ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={source}
            alt=""
            draggable={false}
            loading={type === "image" ? "lazy" : undefined}
            className={
              type === "pdf"
                ? "h-full w-full object-cover object-top"
                : "h-full w-full object-cover"
            }
            onError={handleImageError}
          />
          {type === "video" && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-xs text-white">
              ▶
            </span>
          )}
        </>
      ) : (
        icon
      )}
    </span>
  );
}

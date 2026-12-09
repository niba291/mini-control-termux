"use client";

import { useRef, useState } from "react";
import { FileEntry } from "@/utils/api";
import { getFileIcon, getMediaType } from "@/utils/media";

interface MediaThumbnailProps {
  entry: FileEntry;
  size?: "list" | "grid";
}

export default function MediaThumbnail({
  entry,
  size = "list",
}: MediaThumbnailProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [failedPath, setFailedPath] = useState<string | null>(null);

  const isSvg = entry.name.toLowerCase().endsWith(".svg");
  const type = entry.is_dir || isSvg ? "none" : getMediaType(entry.name);
  const isMedia = type === "image" || type === "video" || type === "pdf";
  const failed = failedPath === entry.path;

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
      {failed ? (
        icon
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/files/thumbnail/${type}?path=${encodeURIComponent(entry.path)}`}
            loading="lazy"
            decoding="async"
            alt=""
            draggable={false}
            className={
              type === "pdf"
                ? "h-full w-full object-cover object-top"
                : "h-full w-full object-cover"
            }
            onError={() => setFailedPath(entry.path)}
          />
          {type === "video" && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-xs text-white">
              ▶
            </span>
          )}
        </>
      )}
    </span>
  );
}

"use client";

import { useState } from "react";
import { FileEntry } from "@/utils/api";
import { getFileIcon } from "@/utils/media";

interface MediaThumbnailProps {
  entry: FileEntry;
  size?: "list" | "grid";
}

export default function MediaThumbnail({
  entry,
  size = "list",
}: MediaThumbnailProps) {
  const [failedPath, setFailedPath] = useState<string | null>(null);

  const type = entry.thumbnail_type;
  const isMedia = type === "image" || type === "video" || type === "pdf";
  const version = entry.modified === null ? null : `${entry.modified}-${entry.size}`;
  const cacheKey = version === null ? entry.path : `${entry.path}|${version}`;
  const failed = failedPath === cacheKey;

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

  const src = `/api/files/thumbnail/${type}?path=${encodeURIComponent(entry.path)}${
    version === null ? "" : `&v=${version}`
  }`;

  return (
    <span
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
            src={src}
            loading="lazy"
            decoding="async"
            alt=""
            draggable={false}
            className={
              type === "pdf"
                ? "h-full w-full object-cover object-top"
                : "h-full w-full object-cover"
            }
            onError={() => setFailedPath(cacheKey)}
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

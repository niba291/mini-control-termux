"use client";

import { useEffect, useRef, useState } from "react";
import { FileEntry } from "@/utils/api";
import { getFileIcon, getMediaType } from "@/utils/media";
import { getPdfThumbnail } from "@/utils/pdf-thumbnail";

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
  const thumbnailRef = useRef<HTMLSpanElement>(null);
  const [videoThumbnail, setVideoThumbnail] = useState<string | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pdfThumbnail, setPdfThumbnail] = useState<string | null>(null);
  const [pdfFailed, setPdfFailed] = useState(false);

  useEffect(() => {
    if ((type !== "video" && type !== "pdf") || visible || !thumbnailRef.current) {
      return;
    }

    const observer = new IntersectionObserver(([intersection]) => {
      if (!intersection.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: "120px" });

    observer.observe(thumbnailRef.current);
    return () => observer.disconnect();
  }, [type, visible]);

  useEffect(() => {
    if (type !== "video" || !visible) return;

    let active = true;
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";

    const captureFrame = () => {
      if (!active || !video.videoWidth || !video.videoHeight) return;

      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable");
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        setVideoThumbnail(canvas.toDataURL("image/jpeg", 0.72));
      } catch {
        setVideoFailed(true);
      }
    };

    video.onloadedmetadata = () => {
      if (video.duration > 0.1) {
        video.currentTime = Math.min(0.1, video.duration / 2);
      } else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        captureFrame();
      }
    };
    video.onseeked = captureFrame;
    video.onloadeddata = () => {
      if (video.duration <= 0.1) captureFrame();
    };
    video.onerror = () => setVideoFailed(true);
    video.src = contentUrl;
    video.load();

    return () => {
      active = false;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [contentUrl, type, visible]);

  useEffect(() => {
    if (type !== "pdf" || !visible) return;

    let active = true;

    void getPdfThumbnail(contentUrl).then((thumbnail) => {
      if (!active) return;
      if (thumbnail) {
        setPdfThumbnail(thumbnail);
      } else {
        setPdfFailed(true);
      }
    });

    return () => {
      active = false;
    };
  }, [contentUrl, type, visible]);

  const showImage = type === "image" && !imageFailed;
  const showVideo = type === "video" && videoThumbnail && !videoFailed;
  const showPdf = type === "pdf" && pdfThumbnail && !pdfFailed;

  if (type !== "image" && type !== "video" && type !== "pdf") {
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
      ref={thumbnailRef}
      className={
        size === "grid"
          ? "relative flex aspect-4/3 w-full shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-active"
          : "relative flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-active"
      }
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={contentUrl}
          alt=""
          draggable={false}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : showVideo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={videoThumbnail}
          alt=""
          draggable={false}
          className="h-full w-full object-cover"
        />
      ) : showPdf ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={pdfThumbnail}
          alt=""
          draggable={false}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <span className="text-lg leading-none select-none">
          {getFileIcon(entry.name, entry.is_dir)}
        </span>
      )}
      {type === "video" && showVideo && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/20 text-xs text-white">
          ▶
        </span>
      )}
    </span>
  );
}
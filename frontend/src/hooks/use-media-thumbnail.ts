"use client";

import { useEffect, useRef, useState } from "react";
import { MediaType } from "@/utils/media";
import { getPdfThumbnail } from "@/utils/pdf-thumbnail";

interface UseMediaThumbnailOptions {
  type: MediaType;
  contentUrl: string;
}

export function useMediaThumbnail({
  type,
  contentUrl,
}: UseMediaThumbnailOptions) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [videoThumbnail, setVideoThumbnail] = useState<string | null>(null);
  const [pdfThumbnail, setPdfThumbnail] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  const isMedia = type === "image" || type === "video" || type === "pdf";

  useEffect(() => {
    if (
      (type !== "video" && type !== "pdf") ||
      visible ||
      !containerRef.current
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([intersection]) => {
        if (!intersection.isIntersecting) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "120px" }
    );

    observer.observe(containerRef.current);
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

  const source =
    type === "image"
      ? contentUrl
      : type === "video"
        ? videoThumbnail
        : type === "pdf"
          ? pdfThumbnail
          : null;

  const failed =
    type === "image" ? imageFailed : type === "video" ? videoFailed : pdfFailed;

  const handleImageError = () => {
    if (type === "image") setImageFailed(true);
    else if (type === "video") setVideoFailed(true);
    else if (type === "pdf") setPdfFailed(true);
  };

  return {
    containerRef,
    isMedia,
    source,
    showThumbnail: !!source && !failed,
    handleImageError,
  };
}

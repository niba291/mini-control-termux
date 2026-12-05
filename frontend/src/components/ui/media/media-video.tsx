"use client";

import { RefObject } from "react";

interface MediaVideoProps {
  src: string;
  videoRef: RefObject<HTMLVideoElement | null>;
}

export default function MediaVideo({ src, videoRef }: MediaVideoProps) {
  return (
    <video
      ref={videoRef}
      key={src}
      controls
      preload="metadata"
      src={src}
      autoPlay={true}
      loop={true}
      className="max-w-full max-h-full text-primary-foreground"
    />
  );
}

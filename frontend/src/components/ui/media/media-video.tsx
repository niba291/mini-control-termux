"use client";

import { RefObject } from "react";

interface MediaVideoProps {
  src: string;
  videoRef: RefObject<HTMLVideoElement | null>;
  loop: boolean;
  onEnded?: () => void;
}

export default function MediaVideo({
  src,
  videoRef,
  loop,
  onEnded,
}: MediaVideoProps) {
  return (
    <video
      ref={videoRef}
      key={src}
      controls
      preload="metadata"
      src={src}
      autoPlay={true}
      loop={loop}
      tabIndex={-1}
      onFocus={(event) => event.currentTarget.blur()}
      onEnded={onEnded}
      className="max-w-full max-h-full text-primary-foreground"
    />
  );
}

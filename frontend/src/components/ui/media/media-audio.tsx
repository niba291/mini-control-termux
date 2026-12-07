"use client";

import { RefObject } from "react";

interface MediaAudioProps {
  src: string;
  audioRef: RefObject<HTMLAudioElement | null>;
  loop: boolean;
  onEnded?: () => void;
}

export default function MediaAudio({
  src,
  audioRef,
  loop,
  onEnded,
}: MediaAudioProps) {
  return (
    <audio
      ref={audioRef}
      controls
      preload="metadata"
      autoPlay={true}
      loop={loop}
      onEnded={onEnded}
      tabIndex={-1}
      onFocus={(event) => event.currentTarget.blur()}
      src={src}
      className="w-full max-w-xl"
    />
  );
}

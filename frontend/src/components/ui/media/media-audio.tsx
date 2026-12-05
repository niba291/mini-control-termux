"use client";

import { RefObject } from "react";

interface MediaAudioProps {
  src: string;
  audioRef: RefObject<HTMLAudioElement | null>;
}

export default function MediaAudio({ src, audioRef }: MediaAudioProps) {
  return (
    <audio
      ref={audioRef}
      controls
      preload="metadata"
      autoPlay={true}
      src={src}
      className="w-full max-w-xl"
    />
  );
}

"use client";

import { RefObject } from "react";

interface MediaImageProps {
  src: string;
  alt: string;
  zoom: number;
  imageRef: RefObject<HTMLImageElement | null>;
  viewportRef: RefObject<HTMLDivElement | null>;
  imageSize: { width: number; height: number };
  viewportSize: { width: number; height: number };
  onLoad: () => void;
}

export default function MediaImage({
  src,
  alt,
  zoom,
  imageRef,
  viewportRef,
  imageSize,
  viewportSize,
  onLoad,
}: MediaImageProps) {
  return (
    <div ref={viewportRef} className="h-full w-full overflow-auto">
      <div
        className="flex items-center justify-center"
        style={{
          width: Math.max(viewportSize.width, imageSize.width * zoom),
          height: Math.max(viewportSize.height, imageSize.height * zoom),
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={src}
          ref={imageRef}
          src={src}
          alt={alt}
          className="block max-w-none max-h-none object-contain"
          style={{
            width: imageSize.width ? imageSize.width * zoom : undefined,
            height: imageSize.height ? imageSize.height * zoom : undefined,
          }}
          onLoad={onLoad}
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      </div>
    </div>
  );
}

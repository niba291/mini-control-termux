"use client";

import { API_BASE_URL, downloadFile } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import { TEXT } from "@/config/texts";
import Button from "@/components/ui/button";
import ViewerPanel from "@/components/ui/viewer-panel";

interface MediaViewerProps {
  entry: { name: string; path: string };
  onClose: () => void;
}

export default function MediaViewer({ entry, onClose }: MediaViewerProps) {
  const type = getMediaType(entry.name);
  const isVideo = type === "video";
  const contentUrl = `${API_BASE_URL}/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  return (
    <ViewerPanel
      title={entry.name}
      path={entry.path}
      icon={type === "video" ? "🎬" : type === "audio" ? "🎵" : "🖼️"}
      className={isVideo ? "border-0 rounded-none bg-transparent shadow-none" : undefined}
      headerClassName={isVideo ? "bg-transparent" : undefined}
      footerClassName={isVideo ? "bg-transparent" : undefined}
      actions={
        <Button variant="ghost" size="xs" onClick={onClose}>
          {TEXT.common.close}
        </Button>
      }
      bodyClassName={
        isVideo
          ? "bg-black flex items-center justify-center overflow-hidden"
          : "bg-terminal-bg flex items-center justify-center p-4 overflow-auto"
      }
      footer={
        <>
          <span className="font-mono text-muted capitalize">{type}</span>
          <div className="flex items-center gap-3">
            <Button
              variant="link"
              size="xs"
              onClick={() => window.open(contentUrl, "_blank")}
            >
              {TEXT.media.openNewTab}
            </Button>
            <Button
              variant="link"
              size="xs"
              onClick={() => downloadFile(entry.path, entry.name)}
            >
              ⬇ {TEXT.common.download}
            </Button>
          </div>
        </>
      }
    >
      {type === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={contentUrl}
          alt={entry.name}
          className="max-w-full max-h-full object-contain rounded-md border border-terminal-border bg-terminal-panel/30"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            target.style.display = "none";
          }}
        />
      ) : type === "audio" ? (
        <audio
          controls
          preload="metadata"
          src={contentUrl}
          className="w-full max-w-xl"
        />
      ) : (
        <video
          controls
          preload="metadata"
          src={contentUrl}
          className="max-w-full max-h-full text-primary-foreground"
        />
      )}
    </ViewerPanel>
  );
}

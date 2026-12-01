"use client";

import { API_BASE_URL, downloadFile, FileEntry } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import { TEXT } from "@/config/texts";
import Button from "@/components/ui/button";
import ViewerPanel from "@/components/ui/viewer-panel";

interface MediaViewerProps {
  entry: { name: string; path: string };
  entries: FileEntry[];
  onNavigate: (entry: FileEntry) => void;
  onClose: () => void;
}

export default function MediaViewer({
  entry,
  entries,
  onNavigate,
  onClose,
}: MediaViewerProps) {
  const type = getMediaType(entry.name);
  const mediaIndex = entries.findIndex((media) => media.path === entry.path);
  const previousEntry = mediaIndex > 0 ? entries[mediaIndex - 1] : null;
  const nextEntry = mediaIndex >= 0 ? entries[mediaIndex + 1] : null;
  const canNavigate = type === "image" || type === "video";
  const contentUrl = `${API_BASE_URL}/api/files/content?path=${encodeURIComponent(
    entry.path
  )}`;

  return (
    <ViewerPanel
      title={entry.name}
      path={entry.path}
      icon={type === "video" ? "🎬" : type === "audio" ? "🎵" : "🖼️"}
      className="border-0 rounded-none bg-transparent shadow-none"
      headerClassName="bg-transparent"
      footerClassName="bg-transparent"
      actions={
        <Button variant="ghost" size="xs" onClick={onClose}>
          {TEXT.common.close}
        </Button>
      }
      bodyClassName="bg-black flex items-center justify-center overflow-hidden"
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
      <div className="relative flex h-full w-full items-center justify-center">
        {type === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={entry.path}
            src={contentUrl}
            alt={entry.name}
            className="max-w-full max-h-full object-contain"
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
            key={entry.path}
            controls
            preload="metadata"
            src={contentUrl}
            className="max-w-full max-h-full text-primary-foreground"
          />
        )}

        {canNavigate && entries.length > 1 && (
          <>
            <Button
              variant="ghost"
              size="icon"
              className="absolute left-3 top-1/2 -translate-y-1/2 bg-black/50 text-white hover:bg-black/70 hover:text-white disabled:opacity-30"
              onClick={() => previousEntry && onNavigate(previousEntry)}
              disabled={!previousEntry}
              aria-label={TEXT.media.previous}
              title={TEXT.media.previous}
            >
              ‹
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-black/50 text-white hover:bg-black/70 hover:text-white disabled:opacity-30"
              onClick={() => nextEntry && onNavigate(nextEntry)}
              disabled={!nextEntry}
              aria-label={TEXT.media.next}
              title={TEXT.media.next}
            >
              ›
            </Button>
          </>
        )}
      </div>
    </ViewerPanel>
  );
}

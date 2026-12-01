"use client";

import { useCallback, useEffect, useState } from "react";
import { FileEntry } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import Sidebar from "@/components/widget/sidebar";
import FileList from "@/components/widget/file-list";
import FileEditor from "@/components/ui/file-editor";
import MediaViewer from "@/components/ui/media-viewer";
import Terminal from "@/components/ui/terminal";
import Button from "@/components/ui/button";
import { ENV } from "@/config/env";

export default function Home() {
  const [currentPath, setCurrentPath] = useState(ENV.initialPath);
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(ENV.terminalOpen);

  const navigate = useCallback((path: string) => {
    window.history.pushState(null, "", `?path=${encodeURIComponent(path)}`);
    setCurrentPath(path);
    setSelectedFile(null);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentPath(params.get("path") || ENV.initialPath);

    const handlePop = () => {
      const p =
        new URLSearchParams(window.location.search).get("path") ||
        ENV.initialPath;
      setCurrentPath(p);
      setSelectedFile(null);
    };

    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  const mediaType = selectedFile ? getMediaType(selectedFile.name) : "none";

  useEffect(() => {
    if (!selectedFile) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSelectedFile(null);
      }
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [selectedFile]);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-foreground">
      <Sidebar
        currentPath={currentPath}
        onNavigate={navigate}
        terminalOpen={terminalOpen}
        onToggleTerminal={() => setTerminalOpen((open) => !open)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full">
        <div className="flex-1 min-h-0">
          <FileList
            path={currentPath}
            onNavigate={navigate}
            onFileSelect={setSelectedFile}
          />
        </div>

        {terminalOpen && (
          <div
            className="shrink-0 border-t border-terminal-border bg-terminal-bg p-3"
            style={{ height: ENV.terminalHeight }}
          >
            <Terminal
              cwd={
                currentPath && currentPath !== "/" ? currentPath : undefined
              }
            />
          </div>
        )}
      </main>

      {selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 md:p-10">
          <div
            className="w-full h-full flex"
            style={{
              maxWidth: ENV.viewerMaxWidth,
              maxHeight: ENV.viewerMaxHeight,
            }}
          >
            {mediaType === "image" ||
            mediaType === "video" ||
            mediaType === "audio" ? (
              <MediaViewer
                entry={selectedFile}
                onClose={() => setSelectedFile(null)}
              />
            ) : (
              <FileEditor
                entry={selectedFile}
                onClose={() => setSelectedFile(null)}
              />
            )}
          </div>
        </div>
      )}

      <Button
        variant="primary"
        size="fab"
        pill
        onClick={() => setTerminalOpen((open) => !open)}
        className="md:hidden fixed bottom-4 right-4 z-40 shadow-lg"
        aria-label="Terminal"
      >
        ⌨️
      </Button>
    </div>
  );
}

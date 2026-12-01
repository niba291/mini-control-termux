"use client";

import { useCallback, useEffect, useState } from "react";
import { FileEntry } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import Sidebar from "@/components/widget/sidebar";
import FileList from "@/components/widget/file-list";
import FileEditor from "@/components/ui/file-editor";
import MediaViewer from "@/components/ui/media-viewer";
import Terminal from "@/components/ui/terminal";

export default function Home() {
  const [currentPath, setCurrentPath] = useState("/");
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);
  const [terminalOpen, setTerminalOpen] = useState(false);

  const navigate = useCallback((path: string) => {
    window.history.pushState(null, "", `?path=${encodeURIComponent(path)}`);
    setCurrentPath(path);
    setSelectedFile(null);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentPath(params.get("path") || "/");

    const handlePop = () => {
      const p = new URLSearchParams(window.location.search).get("path") || "/";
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
    <div className="flex h-screen overflow-hidden bg-[#f8f9fa] dark:bg-zinc-950 text-zinc-800 dark:text-zinc-100">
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
          <div className="h-[38vh] shrink-0 border-t border-zinc-800 bg-zinc-950 p-3">
            <Terminal
              cwd={
                currentPath && currentPath !== "/" ? currentPath : undefined
              }
            />
          </div>
        )}
      </main>

      {selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 md:p-10">
          <div className="w-full max-w-4xl h-full max-h-[85vh] flex">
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

      <button
        onClick={() => setTerminalOpen((open) => !open)}
        className="md:hidden fixed bottom-4 right-4 z-40 w-12 h-12 rounded-full bg-blue-600 text-white shadow-lg flex items-center justify-center text-lg"
        aria-label="Terminal"
      >
        ⌨️
      </button>
    </div>
  );
}

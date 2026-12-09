"use client";

import { useCallback, useEffect, useState } from "react";
import { FileEntry } from "@/utils/api";
import { getMediaType } from "@/utils/media";
import Sidebar from "@/components/widget/sidebar";
import FileList from "@/components/widget/file-list";
import DockerPanel from "@/components/widget/docker-panel";
import CronPanel from "@/components/widget/cron-panel";
import ProcessesPanel from "@/components/widget/processes-panel";
import { FileEditor } from "@/components/ui/files";
import { MediaViewer } from "@/components/ui/media";
import { Terminal } from "@/components/ui/terminal";
import { Button } from "@/components/ui/buttons";
import { ENV } from "@/config/env";
import { TEXT } from "@/config/texts";
import { MainView } from "@/config/views";
import { useSettings } from "@/hooks/use-settings";

export default function Home() {
  const [currentPath, setCurrentPath] = useState(ENV.initialPath);
  const [view, setView] = useState<MainView>("files");
  const [selectedFile, setSelectedFile] = useState<FileEntry | null>(null);
  const [mediaEntries, setMediaEntries] = useState<FileEntry[]>([]);
  const [terminalOpen, setTerminalOpen] = useState(ENV.terminalOpen);
  const { shortcuts } = useSettings();

  const handleFileSelect = useCallback(
    (entry: FileEntry, entries: FileEntry[]) => {
      setSelectedFile(entry);
      setMediaEntries(entries);
    },
    []
  );

  const closeViewer = useCallback(() => {
    setSelectedFile(null);
    setMediaEntries([]);
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState(null, "", `?path=${encodeURIComponent(path)}`);
    setCurrentPath(path);
    setView("files");
    closeViewer();
  }, [closeViewer]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrentPath(params.get("path") || ENV.initialPath);

    const handlePop = () => {
      const p =
        new URLSearchParams(window.location.search).get("path") ||
        ENV.initialPath;
      setCurrentPath(p);
      setView("files");
      closeViewer();
    };

    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, [closeViewer]);

  const mediaType = selectedFile ? getMediaType(selectedFile.name) : "none";

  useEffect(() => {
    if (!selectedFile) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== (shortcuts["close"] ?? "Escape")) return;
      if (document.fullscreenElement) return;
      event.preventDefault();
      closeViewer();
    };

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [selectedFile, closeViewer, shortcuts]);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-foreground">
      <Sidebar
        currentPath={currentPath}
        onNavigate={navigate}
        view={view}
        onOpenView={setView}
        terminalOpen={terminalOpen}
        onToggleTerminal={() => setTerminalOpen((open) => !open)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full">
        <div className="flex-1 min-h-0">
          {view === "docker" ? (
            <DockerPanel />
          ) : view === "cron" ? (
            <CronPanel />
          ) : view === "processes" ? (
            <ProcessesPanel />
          ) : (
            <FileList
              path={currentPath}
              onNavigate={navigate}
              onFileSelect={handleFileSelect}
            />
          )}
        </div>

        {terminalOpen && (
          <div
            className="shrink-0 border-t border-terminal-border bg-terminal-bg"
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
            mediaType === "audio" ||
            mediaType === "pdf" ? (
              <MediaViewer
                entry={selectedFile}
                entries={mediaEntries}
                onNavigate={setSelectedFile}
                onClose={closeViewer}
              />
            ) : (
              <FileEditor
                entry={selectedFile}
                onClose={closeViewer}
              />
            )}
          </div>
        </div>
      )}

      <Button
        variant="primary"
        size="fab"
        pill
        active={view === "processes"}
        onClick={() =>
          setView((current) =>
            current === "processes" ? "files" : "processes"
          )
        }
        className="md:hidden fixed bottom-4 right-36 z-40 shadow-lg"
        aria-label={TEXT.processes.title}
        aria-pressed={view === "processes"}
      >
        📋
      </Button>

      <Button
        variant="primary"
        size="fab"
        pill
        active={view === "docker"}
        onClick={() =>
          setView((current) => (current === "docker" ? "files" : "docker"))
        }
        className="md:hidden fixed bottom-4 right-20 z-40 shadow-lg"
        aria-label={TEXT.docker.title}
        aria-pressed={view === "docker"}
      >
        🐳
      </Button>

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

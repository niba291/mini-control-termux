"use client";

import { UploadJob } from "@/hooks/use-file-uploads";
import { TEXT } from "@/config/texts";
import { formatBytes } from "@/utils/media";
import Button from "@/components/ui/button";

interface FileUploadPanelProps {
  dragOverFiles: boolean;
  preparingDrop: boolean;
  jobs: UploadJob[];
  onClearFinished: () => void;
}

export default function FileUploadPanel({
  dragOverFiles,
  preparingDrop,
  jobs,
  onClearFinished,
}: FileUploadPanelProps) {
  const totalBytes = jobs.reduce((total, job) => total + job.size, 0);
  const loadedBytes = jobs.reduce((total, job) => total + job.loaded, 0);
  const progress =
    totalBytes > 0
      ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
      : 0;
  const completed = jobs.filter((job) => job.status === "completed").length;

  return (
    <>
      {dragOverFiles && (
        <div className="absolute inset-3 z-70 pointer-events-none flex items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-primary-soft/95 backdrop-blur-sm">
          <div className="text-center">
            <span className="block text-4xl mb-2">📤</span>
            <p className="text-sm font-medium text-primary-strong">
              {TEXT.message.dropFiles}
            </p>
          </div>
        </div>
      )}

      {(jobs.length > 0 || preparingDrop) && (
        <div className="fixed bottom-4 left-4 z-80 max-h-[min(60vh,32rem)] w-[min(360px,calc(100vw-2rem))] space-y-2 overflow-y-auto">
          <div className="flex items-center justify-between px-1 text-xs font-medium text-muted">
            <span>{TEXT.message.uploads}</span>
            <Button
              variant="ghost"
              size="none"
              className="text-xs"
              onClick={onClearFinished}
            >
              {TEXT.message.clearUploads}
            </Button>
          </div>
          {preparingDrop && jobs.length === 0 && (
            <div className="rounded-xl border border-border bg-surface/95 p-3 text-xs text-muted shadow-2xl backdrop-blur">
              <span className="animate-pulse">
                {TEXT.message.preparingUploads}
              </span>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-active"
                role="progressbar"
                aria-label={TEXT.message.uploads}
              >
                <div className="h-full w-1/3 animate-pulse rounded-full bg-primary-solid" />
              </div>
            </div>
          )}
          {jobs.length > 0 && (
            <div className="rounded-xl border border-border bg-surface/95 p-3 shadow-2xl backdrop-blur">
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] text-muted">
                <span>
                  {completed} / {jobs.length} archivos
                </span>
                <span>
                  {formatBytes(loadedBytes)} / {formatBytes(totalBytes)}
                </span>
              </div>
              <div
                className="h-1.5 overflow-hidden rounded-full bg-surface-active"
                role="progressbar"
                aria-label={TEXT.message.uploads}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
              >
                <div
                  className="h-full rounded-full bg-primary-solid transition-[width] duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          {jobs.map((job) => (
            <div
              key={job.id}
              className="rounded-xl border border-border bg-surface/95 p-3 shadow-2xl backdrop-blur"
            >
              <div className="flex items-center gap-3">
                <span className="text-lg">
                  {job.status === "completed"
                    ? "✅"
                    : job.status === "failed"
                      ? "⚠️"
                      : "📤"}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-medium text-foreground"
                    title={job.name}
                  >
                    {job.name}
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {job.status === "completed"
                      ? TEXT.message.uploadComplete
                      : job.status === "failed"
                        ? job.error || TEXT.message.uploadFailed
                        : `${job.progress}% · ${formatBytes(job.loaded)} / ${formatBytes(job.size)}`}
                  </p>
                </div>
              </div>
              {job.status === "uploading" && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-active">
                  <div
                    className="h-full rounded-full bg-primary-solid transition-all duration-200"
                    style={{ width: `${job.progress}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

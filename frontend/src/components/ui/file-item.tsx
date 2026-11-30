import { FileEntry } from "@/utils/api";

interface FileItemProps {
  entry: FileEntry;
  onEnter?: (entry: FileEntry) => void;
}

export default function FileItem({ entry, onEnter }: FileItemProps) {
  const handleClick = () => {
    if (entry.is_dir && onEnter) {
      onEnter(entry);
    }
  };

  return (
    <div
      className="flex items-center justify-between px-3 py-2 text-sm border-b border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-900/50 cursor-pointer rounded-md transition-colors"
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" && entry.is_dir && onEnter) {
          onEnter(entry);
        }
      }}
      role="button"
      tabIndex={entry.is_dir ? 0 : -1}
    >
      <div className="flex items-center gap-3 min-w-0">
        {entry.is_dir ? (
          <span className="text-blue-600 dark:text-blue-400 select-none">📁</span>
        ) : (
          <span className="text-zinc-400 select-none">📄</span>
        )}
        <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
          {entry.name}
        </span>
      </div>
      {!entry.is_dir && (
        <span className="text-xs text-zinc-500 dark:text-zinc-500">
          {(entry.size / 1024).toFixed(1)} KB
        </span>
      )}
    </div>
  );
}

"use client";

import { downloadFile, FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { ContextMenu, MenuItem } from "@/components/ui/overlays";
import { ContextMenuState } from "@/hooks/use-context-menu";

interface FileContextMenuProps {
  menu: ContextMenuState<FileEntry> | null;
  clipboard: FileEntry[] | null;
  selectedEntries: FileEntry[];
  onCut: (entries: FileEntry[]) => void;
  onRename: (entry: FileEntry) => void;
  onDelete: (entries: FileEntry[]) => void;
  onPaste: () => void;
  onNewFolder: () => void;
  onNewDocument: () => void;
  onUploadFile: () => void;
  onUploadFolder: () => void;
  onClose: () => void;
}

export default function FileContextMenu({
  menu,
  clipboard,
  selectedEntries,
  onCut,
  onRename,
  onDelete,
  onPaste,
  onNewFolder,
  onNewDocument,
  onUploadFile,
  onUploadFolder,
  onClose,
}: FileContextMenuProps) {
  if (!menu) return null;

  const entry = menu.entry;
  const targets = entry
    ? selectedEntries.length > 1 &&
      selectedEntries.some((item) => item.path === entry.path)
      ? selectedEntries
      : [entry]
    : [];
  const multiple = targets.length > 1;

  const items: MenuItem[] = entry
    ? [
        ...(!entry.is_dir && !multiple
          ? [
              {
                label: TEXT.action.download,
                icon: "⬇️",
                onClick: () => downloadFile(entry.path, entry.name),
              },
            ]
          : []),
        {
          label: multiple
            ? TEXT.action.cutMany(targets.length)
            : TEXT.action.cut,
          icon: "✂️",
          onClick: () => onCut(targets),
        },
        ...(!multiple
          ? [
              {
                label: TEXT.action.rename,
                icon: "✏️",
                onClick: () => onRename(entry),
              },
            ]
          : []),
        {
          label: multiple
            ? TEXT.action.deleteMany(targets.length)
            : TEXT.action.delete,
          icon: "🗑️",
          danger: true,
          onClick: () => onDelete(targets),
        },
      ]
    : [
        ...(clipboard && clipboard.length > 0
          ? [
              {
                label:
                  clipboard.length === 1
                    ? TEXT.files.pasteName(clipboard[0].name)
                    : TEXT.files.pasteCount(clipboard.length),
                icon: "📋",
                onClick: onPaste,
              },
            ]
          : []),
        {
          label: TEXT.action.newFolder,
          icon: "📁",
          onClick: onNewFolder,
        },
        {
          label: TEXT.action.newDocument,
          icon: "📝",
          onClick: onNewDocument,
        },
        {
          label: TEXT.action.uploadFile,
          icon: "📤",
          onClick: onUploadFile,
        },
        {
          label: TEXT.action.uploadFolder,
          icon: "📂",
          onClick: onUploadFolder,
        },
      ];

  return (
    <ContextMenu
      x={menu.x}
      y={menu.y}
      items={items}
      onClose={onClose}
    />
  );
}

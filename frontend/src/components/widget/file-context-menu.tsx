"use client";

import { downloadFile, FileEntry } from "@/utils/api";
import { TEXT } from "@/config/texts";
import { ContextMenu, MenuItem } from "@/components/ui/overlays";
import { ContextMenuState } from "@/hooks/use-context-menu";

interface FileContextMenuProps {
  menu: ContextMenuState<FileEntry> | null;
  clipboard: FileEntry | null;
  onCut: (entry: FileEntry) => void;
  onRename: (entry: FileEntry) => void;
  onDelete: (entry: FileEntry) => void;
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

  const items: MenuItem[] = entry
    ? [
        ...(entry.is_dir
          ? []
          : [
              {
                label: TEXT.action.download,
                icon: "⬇️",
                onClick: () => downloadFile(entry.path, entry.name),
              },
            ]),
        {
          label: TEXT.action.cut,
          icon: "✂️",
          onClick: () => onCut(entry),
        },
        {
          label: TEXT.action.rename,
          icon: "✏️",
          onClick: () => onRename(entry),
        },
        {
          label: TEXT.action.delete,
          icon: "🗑️",
          danger: true,
          onClick: () => onDelete(entry),
        },
      ]
    : [
        ...(clipboard
          ? [
              {
                label: TEXT.files.pasteName(clipboard.name),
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

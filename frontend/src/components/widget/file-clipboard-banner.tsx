"use client";

import { Button } from "@/components/ui/buttons";

interface FileClipboardBannerProps {
  name: string;
  onCancel: () => void;
}

export default function FileClipboardBanner({
  name,
  onCancel,
}: FileClipboardBannerProps) {
  return (
    <div className="flex items-center justify-between gap-3 px-6 py-2 bg-primary-soft border-b border-primary-border text-xs text-primary-strong">
      <span className="truncate">
        ✂️ <strong>{name}</strong> listo para pegar — abre una carpeta y usa
        «Pegar» (click derecho en el fondo)
      </span>
      <Button
        variant="primaryLink"
        size="none"
        onClick={onCancel}
        className="shrink-0"
      >
        Cancelar
      </Button>
    </div>
  );
}

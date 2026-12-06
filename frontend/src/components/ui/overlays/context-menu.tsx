"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ListItem } from "@/components/ui/buttons";
import MenuPanel from "@/components/ui/overlays/menu-panel";
import { useSettings } from "@/hooks/use-settings";

export interface MenuItem {
  label: string;
  icon?: string;
  onClick: () => void;
  danger?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

export default function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  const [mounted, setMounted] = useState(false);
  const { shortcuts } = useSettings();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const margin = 8;
    const nx = Math.min(x, window.innerWidth - rect.width - margin);
    const ny = Math.min(y, window.innerHeight - rect.height - margin);
    setPos({ x: Math.max(margin, nx), y: Math.max(margin, ny) });
  }, [x, y]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === (shortcuts["close"] ?? "Escape")) onClose();
    };
    const handleScroll = () => onClose();

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [onClose, shortcuts]);

  if (!mounted) return null;

  return createPortal(
    <MenuPanel
      ref={ref}
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-100 min-w-47.5 py-1.5"
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, index) => (
        <ListItem
          key={index}
          size="md"
          danger={item.danger}
          leading={
            item.icon ? (
              <span className="text-base leading-none">{item.icon}</span>
            ) : undefined
          }
          onClick={() => {
            item.onClick();
            onClose();
          }}
        >
          {item.label}
        </ListItem>
      ))}
    </MenuPanel>,
    document.body
  );
}

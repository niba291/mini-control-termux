"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileEntry } from "@/utils/api";

export interface LassoRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface UseFileSelectionOptions {
  path: string;
  entries: FileEntry[];
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  additive: boolean;
  base: Set<string>;
  active: boolean;
}

const LASSO_THRESHOLD = 4;

function intersects(
  area: { left: number; top: number; right: number; bottom: number },
  rect: DOMRect
): boolean {
  return (
    area.left < rect.right &&
    area.right > rect.left &&
    area.top < rect.bottom &&
    area.bottom > rect.top
  );
}

export function useFileSelection({ path, entries }: UseFileSelectionOptions) {
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [lasso, setLasso] = useState<LassoRect | null>(null);
  const [activePath, setActivePath] = useState(path);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const anchorRef = useRef<string | null>(null);

  if (activePath !== path) {
    setActivePath(path);
    setSelectedPaths(new Set());
    setSelectionMode(false);
    setLasso(null);
  }

  useEffect(() => {
    dragRef.current = null;
    anchorRef.current = null;
  }, [path]);

  const clearSelection = useCallback(() => {
    setSelectionMode(false);
    setSelectedPaths(new Set());
    anchorRef.current = null;
  }, []);

  useEffect(() => {
    if (selectedPaths.size === 0 && !selectionMode) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (document.querySelector('[role="dialog"]')) return;
      clearSelection();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [clearSelection, selectedPaths.size, selectionMode]);

  const changeSelectionMode = useCallback(
    (enabled: boolean) => {
      if (!enabled) {
        clearSelection()
      }else{
        setSelectionMode(enabled);
      }
    },
    [clearSelection]
  );

  const togglePath = useCallback((target: string) => {
    setSelectedPaths((current) => {
      const next = new Set(current);
      if (next.has(target)) next.delete(target);
      else next.add(target);
      return next;
    });
    anchorRef.current = target;
  }, []);

  const selectRange = useCallback(
    (target: string) => {
      const paths = entries.map((entry) => entry.path);
      const targetIndex = paths.indexOf(target);
      if (targetIndex === -1) return;

      const anchor = anchorRef.current;
      const anchorIndex = anchor ? paths.indexOf(anchor) : -1;
      if (anchorIndex === -1) {
        setSelectedPaths(new Set([target]));
        anchorRef.current = target;
        return;
      }

      const from = Math.min(anchorIndex, targetIndex);
      const to = Math.max(anchorIndex, targetIndex);
      setSelectedPaths(new Set(paths.slice(from, to + 1)));
    },
    [entries]
  );

  const handleItemClick = useCallback(
    (entry: FileEntry, event: React.MouseEvent): boolean => {
      if (event.shiftKey) {
        selectRange(entry.path);
        return true;
      }

      if (event.ctrlKey || event.metaKey || selectionMode) {
        togglePath(entry.path);
        return true;
      }

      if (selectedPaths.size > 0) clearSelection();
      return false;
    },
    [clearSelection, selectRange, selectedPaths.size, selectionMode, togglePath]
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || event.pointerType === "touch") return;

      const target = event.target as HTMLElement;
      if (
        target.closest("button, a, input, select, textarea, [role='button']")
      ) {
        return;
      }

      const surface = surfaceRef.current;
      if (!surface) return;

      const rect = surface.getBoundingClientRect();
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: event.clientX - rect.left,
        originY: event.clientY - rect.top,
        additive: event.ctrlKey || event.metaKey,
        base: new Set(selectedPaths),
        active: false,
      };
      surface.setPointerCapture(event.pointerId);
    },
    [selectedPaths]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      const surface = surfaceRef.current;
      if (!drag || !surface || drag.pointerId !== event.pointerId) return;

      if (!drag.active) {
        const distance = Math.hypot(
          event.clientX - drag.startX,
          event.clientY - drag.startY
        );
        if (distance < LASSO_THRESHOLD) return;
        drag.active = true;
      }

      event.preventDefault();

      const rect = surface.getBoundingClientRect();
      const currentX = event.clientX - rect.left;
      const currentY = event.clientY - rect.top;
      setLasso({
        left: Math.min(drag.originX, currentX),
        top: Math.min(drag.originY, currentY),
        width: Math.abs(currentX - drag.originX),
        height: Math.abs(currentY - drag.originY),
      });

      const area = {
        left: Math.min(drag.startX, event.clientX),
        top: Math.min(drag.startY, event.clientY),
        right: Math.max(drag.startX, event.clientX),
        bottom: Math.max(drag.startY, event.clientY),
      };

      const next = new Set(drag.additive ? drag.base : []);
      surface
        .querySelectorAll<HTMLElement>("[data-file-path]")
        .forEach((element) => {
          const itemPath = element.dataset.filePath;
          if (!itemPath) return;
          if (intersects(area, element.getBoundingClientRect())) {
            next.add(itemPath);
          }
        });
      setSelectedPaths(next);
      setSelectionMode(entries.length > 0);
    },
    [entries]
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      dragRef.current = null;
      const surface = surfaceRef.current;
      if (surface?.hasPointerCapture(event.pointerId)) {
        surface.releasePointerCapture(event.pointerId);
      }

      if (!drag.active) return;

      setLasso(null);
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    },
    []
  );

  const shouldSuppressClick = useCallback(() => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    return true;
  }, []);

  const selectedEntries = useMemo(
    () => entries.filter((entry) => selectedPaths.has(entry.path)),
    [entries, selectedPaths]
  );

  return {
    selectionMode,
    changeSelectionMode,
    selectedPaths,
    selectedEntries,
    lasso,
    surfaceRef,
    handleItemClick,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    shouldSuppressClick,
    clearSelection,
  };
}

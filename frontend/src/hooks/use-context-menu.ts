"use client";

import { useState } from "react";

export interface ContextMenuState<T> {
  x: number;
  y: number;
  entry?: T;
}

export function useContextMenu<T>() {
  const [menu, setMenu] = useState<ContextMenuState<T> | null>(null);

  const openForEntry = (entry: T, x: number, y: number) => {
    setMenu({ x, y, entry });
  };

  const openAt = (x: number, y: number) => {
    setMenu({ x, y });
  };

  const close = () => setMenu(null);

  return { menu, openForEntry, openAt, close };
}

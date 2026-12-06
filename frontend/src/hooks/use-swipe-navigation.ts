"use client";

import {
  useEffect,
  useRef,
  type RefObject,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { matchesShortcut } from "@/config/shortcuts";

const SWIPE_DISTANCE = 48;
const SWIPE_MAX_DURATION = 700;
const SWIPE_MIN_MOVE = 12;
const DEFAULT_KEYBOARD_IGNORE =
  "input, textarea, select, [contenteditable='true']";

interface SwipePoint {
  clientX: number;
  clientY: number;
}

interface SwipeStart {
  x: number;
  y: number;
  time: number;
  blocked: boolean;
}

interface UseSwipeNavigationOptions {
  enabled?: boolean;
  keyboardEnabled?: boolean;
  touchEnabled?: boolean;
  previousKey?: string;
  nextKey?: string;
  onPrevious: () => void;
  onNext: () => void;
  touchMoveTargetRef?: RefObject<HTMLElement | null>;
  isTouchBlocked?: (touch: SwipePoint) => boolean;
  canSwipe?: () => boolean;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
  keyboardIgnoreSelector?: string;
}

export function useSwipeNavigation({
  enabled = true,
  keyboardEnabled = true,
  touchEnabled = true,
  previousKey,
  nextKey,
  onPrevious,
  onNext,
  touchMoveTargetRef,
  isTouchBlocked,
  canSwipe,
  canGoPrevious = true,
  canGoNext = true,
  keyboardIgnoreSelector = DEFAULT_KEYBOARD_IGNORE,
}: UseSwipeNavigationOptions) {
  const startRef = useRef<SwipeStart | null>(null);
  const optionsRef = useRef({
    onPrevious,
    onNext,
    isTouchBlocked,
    canSwipe,
    canGoPrevious,
    canGoNext,
    keyboardIgnoreSelector,
    touchEnabled,
    previousKey,
    nextKey,
  });

  useEffect(() => {
    optionsRef.current = {
      onPrevious,
      onNext,
      isTouchBlocked,
      canSwipe,
      canGoPrevious,
      canGoNext,
      keyboardIgnoreSelector,
      touchEnabled,
      previousKey,
      nextKey,
    };
  });

  const handleTouchStart = (event: ReactTouchEvent<HTMLElement>) => {
    if (!optionsRef.current.touchEnabled || event.touches.length !== 1) {
      startRef.current = null;
      return;
    }

    const touch = event.touches[0];
    startRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
      blocked: optionsRef.current.isTouchBlocked?.(touch) ?? false,
    };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLElement>) => {
    const start = startRef.current;
    startRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || start.blocked) return;

    const { onPrevious, onNext, canSwipe } = optionsRef.current;
    if (canSwipe && !canSwipe()) return;

    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;

    if (Date.now() - start.time > SWIPE_MAX_DURATION) return;
    if (Math.abs(deltaX) < SWIPE_DISTANCE) return;
    if (Math.abs(deltaX) < Math.abs(deltaY) * 1.4) return;

    if (deltaX < 0) onNext();
    else onPrevious();
  };

  useEffect(() => {
    const target = touchMoveTargetRef?.current;
    if (!enabled || !touchEnabled || !target) return;

    const handleTouchMove = (event: TouchEvent) => {
      const start = startRef.current;
      if (!start || start.blocked || event.touches.length !== 1) return;

      const touch = event.touches[0];
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;

      if (Math.abs(deltaX) < SWIPE_MIN_MOVE) return;
      if (Math.abs(deltaX) < Math.abs(deltaY)) return;

      const { canSwipe } = optionsRef.current;
      if (canSwipe && !canSwipe()) return;

      if (event.cancelable) event.preventDefault();
    };

    target.addEventListener("touchmove", handleTouchMove, { passive: false });
    return () => target.removeEventListener("touchmove", handleTouchMove);
  }, [enabled, touchEnabled, touchMoveTargetRef]);

  useEffect(() => {
    if (!enabled || !keyboardEnabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const previousCombo = optionsRef.current.previousKey ?? "ArrowLeft";
      const nextCombo = optionsRef.current.nextKey ?? "ArrowRight";
      const isPrevious = matchesShortcut(event, previousCombo);
      const isNext = matchesShortcut(event, nextCombo);
      if (!isPrevious && !isNext) return;

      const target = event.target as HTMLElement | null;
      const {
        onPrevious,
        onNext,
        canGoPrevious,
        canGoNext,
        keyboardIgnoreSelector,
      } = optionsRef.current;

      if (target?.closest(keyboardIgnoreSelector)) return;

      if (isPrevious) {
        if (!canGoPrevious) return;
        event.preventDefault();
        onPrevious();
        return;
      }

      if (!canGoNext) return;
      event.preventDefault();
      onNext();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, keyboardEnabled]);

  return { handleTouchStart, handleTouchEnd };
}
